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