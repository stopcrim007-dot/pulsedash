#!/usr/bin/env python3
"""
gfx906_ws_bridge — мост реальной телеметрии 2× AMD Instinct MI50 (gfx906) и
локального инференс-сервера (Strata / Ruby 2.1.3, порт 8080) в PulseNode.

Транслирует метрики в контракт WebSocket-сообщений дашборда (README → TelemetrySource):

    {"env": "local", "type": "series", "data": {"ttft": [...], "gpu": [...], "sessions": [...]}}
    {"env": "local", "type": "logs",   "data": [{"id": "...", "ts": "...", "level": "info|warn", "msg": "..."}]}

Запуск (только aiohttp):

    pip install -r examples/requirements.txt
    python3 examples/gfx906_ws_bridge.py
    # → ws://127.0.0.1:8765/stream

Источники метрик (без rocm-smi --showmemuse — на gfx906 он отдаёт N/A):
  • HBM2 %      : /sys/class/drm/card*/device/mem_info_vram_used ÷ mem_info_vram_total (усреднение по картам)
  • температура : .../device/hwmon/hwmon*/temp1_input   (миллиградусы C)
  • мощность    : .../device/hwmon/hwmon*/power1_input (µW; gfx906 не имеет power1_average)
  • движок      : GET http://127.0.0.1:8080/v1/models (статус ONLINE/OFFLINE, имя модели, latency мс)

События в logs: смена статуса движка, пересечение температуры > 75 °C,
рост HBM2 > 90 % (edge-триггер, без спама) + периодальная сводка телеметрии.
Входящая команда {"type": "refresh"} от кнопки обновления PulseNode — досылает снимок.
"""
from __future__ import annotations

import asyncio
import glob
import json
import time
from collections import deque
from pathlib import Path

import aiohttp
from aiohttp import web

# --------------------------------------------------------------------------- #
#  Конфигурация
# --------------------------------------------------------------------------- #
WS_HOST = "127.0.0.1"
WS_PORT = 8765
WS_PATH = "/stream"
ENV_ID = "local"                    # окружение PulseNode, которое «слышит» мост

ENGINE_URL = "http://127.0.0.1:8080/v1/models"
ENGINE_TIMEOUT_S = 1.0              # таймаут опроса движка
TICK_S = 2.0                        # период опроса движка / тика телеметрии
SERIES_LEN = 28                     # длина серии (совпадает с SERIES_LENGTH в mock.js)

TEMP_ALERT_C = 75.0                 # порог температуры для события в logs
VRAM_ALERT_PCT = 90.0               # порог HBM2 для события в logs
LOG_EVERY_S = 10.0                  # периодическая сводка телеметрии в AgentLog


# --------------------------------------------------------------------------- #
#  Чтение sysfs (gfx906: только карты с HBM2, т.е. сами MI50)
# --------------------------------------------------------------------------- #
def _read_int(path: str):
    """Целое из sysfs-файла; None если файла нет или он нечитаем."""
    try:
        return int(Path(path).read_text().strip())
    except (OSError, ValueError):
        return None


def _mi50_cards():
    """Каталоги card*, у которых есть mem_info_vram_total — т.е. MI50 с HBM2."""
    return [
        c for c in sorted(glob.glob("/sys/class/drm/card*"))
        if Path(f"{c}/device/mem_info_vram_total").exists()
    ]


def _card_hwmon(card: str):
    """Первый hwmon-каталог карты, содержащий temp1_input."""
    for hwmon in sorted(glob.glob(f"{card}/device/hwmon/hwmon*")):
        if Path(f"{hwmon}/temp1_input").exists():
            return hwmon
    return None


def read_vram_pct():
    """Средний % занятой HBM2 по картам MI50. None, если карт не найдено."""
    vals = []
    for card in _mi50_cards():
        used = _read_int(f"{card}/device/mem_info_vram_used")
        total = _read_int(f"{card}/device/mem_info_vram_total")
        if used is not None and total:
            vals.append(used / total * 100.0)
    return sum(vals) / len(vals) if vals else None


def read_temp_c():
    """Средняя температура (°C) по картам MI50. temp1_input — в миллиградусах."""
    vals = []
    for card in _mi50_cards():
        hwmon = _card_hwmon(card)
        if hwmon:
            v = _read_int(f"{hwmon}/temp1_input")
            if v is not None:
                vals.append(v / 1000.0)
    return sum(vals) / len(vals) if vals else None


def read_power_w():
    """Средняя мощность (Вт) по картам MI50.

    gfx906 отдаёт текущее потребление в `power1_input` (микроватты); `power1_average`
    проверяется первым для совместимости, затем следует фолбэк на `power1_input`.
    """
    vals = []
    for card in _mi50_cards():
        hwmon = _card_hwmon(card)
        if hwmon:
            v = _read_int(f"{hwmon}/power1_average")
            if v is None:
                v = _read_int(f"{hwmon}/power1_input")  # gfx906: power1_average отсутствует
            if v is not None:
                vals.append(v / 1e6)
    return sum(vals) / len(vals) if vals else None


# --------------------------------------------------------------------------- #
#  Подсчёт активных сессий: ESTABLISHED-соединения на порт 8080 (/proc/net/tcp*)
# --------------------------------------------------------------------------- #
def parse_established_count(tcp_content: str, port: int = 8080) -> int:
    """Число ESTABLISHED (st=01) соединений с локальным портом `port`.

    `tcp_content` — сырой текст /proc/net/tcp или /proc/net/tcp6 (формат одинаков:
    sl, local_address, rem_address, st, ...). Порт — последний hex-блок после двоеточия
    в local_address; работает и для IPv4, и для IPv4-mapped IPv6-адресов.
    """
    target = f"{port:04X}"
    count = 0
    for line in tcp_content.splitlines()[1:]:  # пропускаем заголовок
        parts = line.split()
        if len(parts) < 4:
            continue
        local_address, st = parts[1], parts[3]
        if ":" not in local_address:
            continue
        port_hex = local_address.rsplit(":", 1)[1]
        if st == "01" and port_hex.upper() == target:  # 01 = TCP_ESTABLISHED
            count += 1
    return count


def count_established_8080(port: int = 8080) -> int:
    """Число ESTABLISHED-соединений на локальный `port`.

    Читает и /proc/net/tcp, и /proc/net/tcp6: движок слушает [::]:8080 (dual-stack),
    поэтому IPv4-клиенты видны как IPv4-mapped-адреса в tcp6 — чтение только tcp
    всегда давало бы 0.
    """
    total = 0
    for path in ("/proc/net/tcp", "/proc/net/tcp6"):
        try:
            with open(path) as f:
                total += parse_established_count(f.read(), port)
        except OSError:
            continue
    return total


# --------------------------------------------------------------------------- #
#  Опрос инференс-движка
# --------------------------------------------------------------------------- #
async def poll_engine(session: aiohttp.ClientSession):
    """GET /v1/models → (online, model, latency_ms). Никогда не бросает."""
    t0 = time.monotonic()
    try:
        timeout = aiohttp.ClientTimeout(total=ENGINE_TIMEOUT_S)
        async with session.get(ENGINE_URL, timeout=timeout) as resp:
            if resp.status != 200:
                return False, None, None
            data = await resp.json(content_type=None)
            latency_ms = (time.monotonic() - t0) * 1000.0
            model = None
            if isinstance(data, dict):
                items = data.get("data")
                if isinstance(items, list) and items and isinstance(items[0], dict):
                    model = items[0].get("id")
            return True, model, latency_ms
    except (aiohttp.ClientError, asyncio.TimeoutError, ValueError, OSError):
        return False, None, None


# --------------------------------------------------------------------------- #
#  Состояние моста
# --------------------------------------------------------------------------- #
class Bridge:
    def __init__(self):
        self.ttft = deque([0.0] * SERIES_LEN, maxlen=SERIES_LEN)
        self.gpu = deque([0.0] * SERIES_LEN, maxlen=SERIES_LEN)
        self.sessions = deque([0] * SERIES_LEN, maxlen=SERIES_LEN)
        self.clients: set[web.WebSocketResponse] = set()
        self.log_seq = 0

    def push_series(self, ttft: float, gpu: float, sessions: int):
        self.ttft.append(ttft)
        self.gpu.append(gpu)
        self.sessions.append(sessions)

    def series_packet(self) -> dict:
        return {
            "env": ENV_ID,
            "type": "series",
            "data": {
                "ttft": list(self.ttft),
                "gpu": list(self.gpu),
                "sessions": list(self.sessions),
            },
        }

    def log_packet(self, level: str, msg: str) -> dict:
        self.log_seq += 1
        return {
            "env": ENV_ID,
            "type": "logs",
            "data": [
                {
                    "id": f"gfx906-{self.log_seq}",
                    "ts": time.strftime("%H:%M:%S"),
                    "level": level,          # "info" | "warn"
                    "msg": msg,
                }
            ],
        }

    async def broadcast(self, packet: dict):
        dead = set()
        for ws in list(self.clients):
            try:
                await ws.send_json(packet)
            except OSError:  # ConnectionResetError / BrokenPipeError на мёртвом сокете
                dead.add(ws)
        self.clients -= dead


# --------------------------------------------------------------------------- #
#  Цикл телеметрии
# --------------------------------------------------------------------------- #
async def telemetry_loop(bridge: Bridge, session: aiohttp.ClientSession):
    prev_online = None
    prev_temp_above = False
    prev_vram_above = False
    last_summary = 0.0

    while True:
        online, model, latency_ms = await poll_engine(session)
        gpu_pct = read_vram_pct()
        temp_c = read_temp_c()
        power_w = read_power_w()

        # --- точка серии: ttft = latency движка, gpu = HBM2 %,
        #     sessions = ESTABLISHED-соединения на 8080 + базовая 1 при ONLINE ---
        ttft_point = latency_ms if (online and latency_ms is not None) else 0.0
        gpu_point = gpu_pct if gpu_pct is not None else 0.0
        sessions_point = count_established_8080() + (1 if online else 0)
        bridge.push_series(ttft_point, gpu_point, sessions_point)

        # --- события в logs (edge-триггер, без спама) ---
        if prev_online is None or online != prev_online:
            if online:
                await bridge.broadcast(
                    bridge.log_packet("info", f"Engine ONLINE · {model or 'unknown model'} · {latency_ms:.0f} ms")
                )
            else:
                await bridge.broadcast(
                    bridge.log_packet("warn", "Engine OFFLINE · 127.0.0.1:8080 не отвечает")
                )
        prev_online = online

        if temp_c is not None:
            above = temp_c > TEMP_ALERT_C
            if above and not prev_temp_above:
                await bridge.broadcast(
                    bridge.log_packet("warn", f"GPU температура {temp_c:.0f} °C > {TEMP_ALERT_C:.0f} °C")
                )
            prev_temp_above = above

        if gpu_pct is not None:
            above = gpu_pct > VRAM_ALERT_PCT
            if above and not prev_vram_above:
                await bridge.broadcast(
                    bridge.log_packet("warn", f"HBM2 занят {gpu_pct:.0f}% > {VRAM_ALERT_PCT:.0f}%")
                )
            prev_vram_above = above

        # --- периодическая сводка телеметрии в AgentLog (temp + power, п.2 ТЗ) ---
        now = time.monotonic()
        if now - last_summary >= LOG_EVERY_S:
            last_summary = now
            status = f"ONLINE ({model})" if online else "OFFLINE"
            lat = f"{latency_ms:.0f} ms" if latency_ms is not None else "—"
            g = f"{gpu_pct:.0f}%" if gpu_pct is not None else "—"
            t = f"{temp_c:.0f} °C" if temp_c is not None else "—"
            p = f"{power_w:.0f} W" if power_w is not None else "—"
            await bridge.broadcast(
                bridge.log_packet("info", f"Телеметрия · движок {status} · {lat} · HBM2 {g} · {t} · {p}")
            )

        # --- снимок серии ---
        await bridge.broadcast(bridge.series_packet())

        await asyncio.sleep(TICK_S)


# --------------------------------------------------------------------------- #
#  WebSocket-эндпоинт
# --------------------------------------------------------------------------- #
async def ws_handler(request: web.Request):
    bridge: Bridge = request.app["bridge"]
    ws = web.WebSocketResponse()
    await ws.prepare(request)
    bridge.clients.add(ws)

    # Сразу отдаём текущий снимок серии (клиент отрисует её до первого тика).
    try:
        await ws.send_json(bridge.series_packet())
    except OSError:  # ConnectionResetError / BrokenPipeError
        bridge.clients.discard(ws)
        return ws

    try:
        async for msg in ws:
            if msg.type == aiohttp.WSMsgType.TEXT:
                try:
                    data = json.loads(msg.data)
                except ValueError:
                    continue
                # Команда refresh от кнопки обновления PulseNode — досылаем снимок.
                if isinstance(data, dict) and data.get("type") == "refresh":
                    await ws.send_json(bridge.series_packet())
            elif msg.type in (
                aiohttp.WSMsgType.CLOSED,
                aiohttp.WSMsgType.CLOSING,
                aiohttp.WSMsgType.ERROR,
            ):
                break
    finally:
        bridge.clients.discard(ws)
    return ws


# --------------------------------------------------------------------------- #
#  Точка входа
# --------------------------------------------------------------------------- #
def main():
    app = web.Application()
    app["bridge"] = Bridge()
    app.router.add_get(WS_PATH, ws_handler)

    async def on_startup(app: web.Application):
        app["session"] = aiohttp.ClientSession()
        app["task"] = asyncio.create_task(telemetry_loop(app["bridge"], app["session"]))

    async def on_cleanup(app: web.Application):
        task = app.get("task")
        if task:
            task.cancel()
        session = app.get("session")
        if session:
            await session.close()

    app.on_startup.append(on_startup)
    app.on_cleanup.append(on_cleanup)

    print(f"gfx906 WS bridge → ws://{WS_HOST}:{WS_PORT}{WS_PATH}  (env={ENV_ID})")
    print(f"engine={ENGINE_URL} · tick={TICK_S}s · series={SERIES_LEN} · Ctrl+C to stop")
    web.run_app(app, host=WS_HOST, port=WS_PORT, print=None)


if __name__ == "__main__":
    main()