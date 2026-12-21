from app.auth.verifier import Auth0Verifier, DisabledVerifier, TokenVerifier
from app.core.config import Settings


def build_verifier(settings: Settings) -> TokenVerifier:
    if settings.auth_provider == "disabled":
        return DisabledVerifier()
    domain = (settings.auth0_domain or "").strip()
    audience = (settings.auth0_audience or "").strip()
    if not domain or not audience:
        raise RuntimeError("AUTH0_DOMAIN and AUTH0_AUDIENCE are required when AUTH_PROVIDER=auth0")
    return Auth0Verifier(domain, audience)
