# Segurança, Parâmetros e Limites

## Parâmetros de ambiente (`.env`)

| Variável | Descrição | Cuidado obrigatório |
| --- | --- | --- |
| `DATABASE_URL` | String de conexão SQLAlchemy | Em Docker, alinhar usuário/senha com `POSTGRES_PASSWORD` |
| `POSTGRES_PASSWORD` | Senha do serviço `db` no Compose | Substituir antes de qualquer exposição |
| `SECRET_KEY` | Chave HMAC-SHA256 dos tokens JWT | Usar string aleatória de 32+ caracteres (a API emite aviso no log se fraca) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Expiração do JWT em minutos | Manter janela curta (padrão `60`) |
| `BOOTSTRAP_ADMIN_EMAIL` | E-mail do admin inicial | Aplicado apenas quando a tabela `users` está vazia |
| `BOOTSTRAP_ADMIN_PASSWORD` | Senha do admin inicial | Trocar após o primeiro login via **Credenciais de acesso** |
| `CORS_ORIGINS` | Origens permitidas (separadas por vírgula) | Restringir apenas aos domínios reais do frontend em produção |
| `GRAFANA_PASSWORD` | Senha do usuário `admin` do Grafana | Definir senha forte antes de expor |

## Controles implementados

- `.env`, arquivos `*.db` / `*.sqlite*`, `node_modules/` e `dist/` estão listados em `.gitignore` e não devem ser versionados.
- O frontend não armazena credenciais padrão no código-fonte; a troca de nome, e-mail e senha exige confirmação da senha atual via `PATCH /api/v1/auth/me` (bcrypt).
- Todas as consultas e mutações operacionais filtram registros pelo `company_id` do usuário autenticado.
- Endpoints administrativos (`units`, criação/edição/exclusão de `equipment`, criação de `sensors`) exigem `role` `admin` ou `super_admin`.
- No `docker-compose.yml`, os serviços expõem portas apenas em `127.0.0.1` para uso local seguro.

## Limites do MVP e checklist para produção

- **Sem controle físico**: não envia comandos a PLCs, atuadores ou sistemas SCADA.
- **Broker MQTT local**: `infra/mosquitto.conf` usa `allow_anonymous true` exclusivamente para desenvolvimento local; em produção configure TLS, usuários/ACLs por dispositivo e certificados.
- **Backend Dockerfile**: usa `uvicorn --reload` para desenvolvimento; remova `--reload` e utilize múltiplos workers atrás de proxy reverso HTTPS (Nginx/Traefik) em produção.
- **Migrações e backup**: implementar Alembic para migrações versionadas, backups automatizados do PostgreSQL, rate limiting no endpoint de login (`/api/v1/auth/login`) e revisão OT/IT.
