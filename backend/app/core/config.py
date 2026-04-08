from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Reads configuration from environment variables or .env file.
    All values can be overridden at deploy time — no code changes needed
    when moving from local SQLite to AWS RDS PostgreSQL.
    """
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # Database — swap to PostgreSQL URL for AWS/GCP/Azure
    database_url: str = "sqlite:///./student_cache.db"

    # Cohere API
    cohere_api_key: str = ""
    cohere_model: str = "command-r-plus-08-2024"

    # Azure OpenAI API
    azure_openai_api_key: str = ""
    azure_openai_endpoint: str = ""
    azure_openai_api_version: str = "2024-02-01"
    azure_openai_deployment_name: str = "gpt-4o-mini"

    # Gemini API
    gemini_api_key: str = ""
    gemini_model: str = "gemini-1.5-flash"

    # App
    app_env: str = "development"
    app_name: str = "KnowYourClass API"
    app_version: str = "0.1.0"

    secret_key:                    str = "tEDMjIDU3xK8m_AHxAlullPzmSVS2b4RafZnW5RwlsLeCkM8QiNNiFdU1YViIPQR"
    access_token_expire_minutes:   int = 30
    refresh_token_expire_days:     int = 7


settings = Settings()
