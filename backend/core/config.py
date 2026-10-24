from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    supabase_url: str
    supabase_service_role_key: str
    frontend_origin: str = "http://localhost:3000"
    local_mode: bool = False
    # The largest file Supabase Storage takes on the project's plan (50 MB on the free plan).
    storage_max_file_mb: int = 50

    model_config = {"env_file": ".env"}


settings = Settings()
