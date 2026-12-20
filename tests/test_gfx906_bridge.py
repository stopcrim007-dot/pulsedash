"""Unit-тесты счётчика активных сессий моста gfx906 (парсинг /proc/net/tcp*).

Проверяют, что ``parse_established_count`` корректно считает ESTABLISHED-соединения
на локальный порт 8080 и не захватывает LISTEN / TIME_WAIT / другие порты,
включая IPv4-mapped IPv6-адреса (движок слушает [::]:8080, dual-stack).

Запуск: python3 -m pytest tests/test_gfx906_bridge.py
"""
import sys
from pathlib import Path

# Делаем examples/ импортируемым (мост лежит рядом с tests/).
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "examples"))

import gfx906_ws_bridge as bridge  # noqa: E402

# Пример /proc/net/tcp (реальный формат). Порт 8080 = 0x1F90, порт 3000 = 0x0BB8.
# Состояния (st): 01=ESTABLISHED, 0A=LISTEN, 06=TIME_WAIT.
TCP_SAMPLE = """  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 0100007F:1F90 0100007F:C000 01 00000000:00000000 00:00000000 00000000  1000        0 12345 1 0000000000000000 100 0 0 10 0
   1: 0100007F:1F90 0100007F:C001 01 00000000:00000000 00:00000000 00000000  1000        0 12346 1 0000000000000000 100 0 0 10 0
   2: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 12347 1 0000000000000000 100 0 0 10 0
   3: 0100007F:1F90 0100007F:C002 06 00000000:00000000 00:00000000 00000000  1000        0 12348 3 0000000000000000 100 0 0 10 0
   4: 0100007F:0BB8 0100007F:D000 01 00000000:00000000 00:00000000 00000000  1000        0 12349 1 0000000000000000 100 0 0 10 0
"""

# Пример /proc/net/tcp6: движок dual-stack [::]:8080, IPv4-клиенты видны как
# IPv4-mapped (::ffff:127.0.0.1) в tcp6.
TCP6_SAMPLE = """  sl  local_address                         rem_address                         st tx_queue rx_queue
   0: 0000000000000000FFFF00000100007F:1F90 0000000000000000FFFF00000100007F:C000 01 00000000:00000000
   1: 00000000000000000000000000000000:1F90 00000000000000000000000000000000:0000 0A 00000000:00000000
"""


def test_counts_established_on_8080():
    # 2 ESTABLISHED (st=01) на 8080; LISTEN (0A) и TIME_WAIT (06) не считаются.
    assert bridge.parse_established_count(TCP_SAMPLE, 8080) == 2


def test_ignores_connections_on_other_ports():
    # ESTABLISHED на порту 3000 (0BB8) не должен попадать в счётчик 8080.
    assert bridge.parse_established_count(TCP_SAMPLE, 3000) == 1


def test_returns_zero_for_header_only():
    header = "  sl  local_address rem_address   st tx_queue rx_queue\n"
    assert bridge.parse_established_count(header, 8080) == 0


def test_counts_ipv4_mapped_ipv6_tcp6():
    # Движок слушает [::]:8080 -> IPv4-клиенты приходят как IPv4-mapped в tcp6.
    assert bridge.parse_established_count(TCP6_SAMPLE, 8080) == 1


def test_count_established_8080_smoke():
    # Смоук: читает настоящие /proc-файлы, возвращает неотрицательное int, не падает.
    n = bridge.count_established_8080()
    assert isinstance(n, int)
    assert n >= 0


# --------------------------------------------------------------------------- #
#  tok/s: парсинг /metrics (Prometheus) и eval-time логов движка
# --------------------------------------------------------------------------- #
# Пример вывода GET /metrics (формат Prometheus, движок Ruby/llama.cpp).
METRICS_SAMPLE = """# HELP llamacpp:predicted_tokens_seconds Generation speed.
# TYPE llamacpp:predicted_tokens_seconds gauge
llamacpp:predicted_tokens_seconds 151.16
# HELP llamacpp:tokens_predicted_total Generated tokens.
# TYPE llamacpp:tokens_predicted_total counter
llamacpp:tokens_predicted_total 397634
# HELP llamacpp:tokens_predicted_seconds_total Generation time.
# TYPE llamacpp:tokens_predicted_seconds_total counter
llamacpp:tokens_predicted_seconds_total 2631.116393
# HELP ruby_slots Number of slots.
# TYPE ruby_slots gauge
ruby_slots{slot="0"} 1
"""

# Пример хвоста логов контейнера ruby-llm (строки eval time / телеметрии Ruby).
LOG_SAMPLE = """g9-server: slot 0: waited 0.00 s, read 27.39 s, wrote 24.65 s: prompt 65734 (0 reused), 3354 generated (stop), 136.1 tok/s, sampled, 1323 MTP cycles (1.54 drafts accepted a cycle)
g9-server: gpu1 throttled: 1137 MHz (top 1700), cap 190 W (at start 190 W), edge 84 C
g9-server: slot 0: waited 0.00 s, read 43.06 s, wrote 1.46 s: prompt 99231 (0 reused), 213 generated (stop), 145.6 tok/s, sampled, 81 MTP cycles (1.63 drafts accepted a cycle)
"""


def test_parse_prometheus_metrics():
    m = bridge.parse_prometheus_metrics(METRICS_SAMPLE)
    assert m["llamacpp:predicted_tokens_seconds"] == 151.16
    assert m["llamacpp:tokens_predicted_total"] == 397634.0
    assert m["llamacpp:tokens_predicted_seconds_total"] == 2631.116393
    assert m["ruby_slots"] == 1.0  # label-блок {slot="0"} отрезается


def test_parse_metrics_tps_gauge():
    # Приоритет 1: gauge llamacpp:predicted_tokens_seconds (мгновенная скорость).
    m = bridge.parse_prometheus_metrics(METRICS_SAMPLE)
    assert bridge.parse_metrics_tps(m, None) == 151.16


def test_parse_metrics_tps_delta():
    # Приоритет 2: дельта счётчиков между тиками, когда gauge отсутствует.
    cur = {"llamacpp:tokens_predicted_total": 1100.0, "llamacpp:tokens_predicted_seconds_total": 10.0}
    prev = {"llamacpp:tokens_predicted_total": 1000.0, "llamacpp:tokens_predicted_seconds_total": 9.0}
    assert bridge.parse_metrics_tps(cur, prev) == 100.0


def test_parse_metrics_tps_idle_returns_none():
    # Движок в простое: gauge=0 и нет prev -> None (read_decode_tps превратит в 0.0).
    assert bridge.parse_metrics_tps({"llamacpp:predicted_tokens_seconds": 0.0}, None) is None


def test_parse_log_tps_eval_time():
    # Фолбэк: последнее tok/s из хвоста логов (строка eval time — самая свежая).
    assert bridge.parse_log_tps(LOG_SAMPLE) == 145.6


def test_parse_log_tps_no_match():
    # Строка без tok/s (например, счётчик прочитанных токенов) — None.
    assert bridge.parse_log_tps("g9-server: slot 0 reads 82076 of 82076 tokens") is None