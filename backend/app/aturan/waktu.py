from datetime import date, datetime, timedelta, timezone

_WIB = timezone(timedelta(hours=7))


def today_wib() -> date:
    """Tanggal hari ini di WIB. Server berjalan di UTC, yang masih kemarin sampai pukul 07.00 WIB."""
    return datetime.now(_WIB).date()
