def promo_price(normal_price: int, discount_percent: int) -> int:
    """Harga setelah diskon, dibulatkan ke rupiah terdekat (setengah dibulatkan ke atas)."""
    return (normal_price * (100 - discount_percent) + 50) // 100
