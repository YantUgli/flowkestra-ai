from pydantic import BaseModel, Field


class ProductInfo(BaseModel):
    nama: str
    harga_normal: int | None = Field(default=None, gt=0)


class ProfileContent(BaseModel):
    nama: str | None = None
    produk: list[ProductInfo] | None = None
    pembeli_utama: str | None = None
    gaya_bahasa: str | None = None
    batas_diskon_persen: int | None = Field(default=None, ge=0, le=100)
    manfaat_boleh_diklaim: list[str] | None = None
    kata_terlarang: list[str] | None = None
    no_wa: str | None = None
    url_halaman: str | None = None
