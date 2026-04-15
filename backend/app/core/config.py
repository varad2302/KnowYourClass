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

    azure_openai_api_key: str = "G4eUqfI2RIyBgHiqP6F9uq6WTRXAs8lp93v62f36WPfdn2x23Il4JQQJ99CDACHYHv6XJ3w3AAAAACOGGhCG"
    azure_openai_endpoint: str = "https://vsk51-mnxk0zrf-eastus2.cognitiveservices.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2025-01-01-preview"
    azure_openai_api_version: str = "2025-01-01-preview"
    azure_openai_deployment_name: str = "gpt-4o"

    # Gemini API
    gemini_api_key: str = ""
    gemini_model: str = "gemini-1.5-flash"

    # App
    app_env: str = "development"
    app_name: str = "KnowYourClass API"
    app_version: str = "0.1.0"

    secret_key:                    str = "examplekey"
    access_token_expire_minutes:   int = 30
    refresh_token_expire_days:     int = 7


settings = Settings()
