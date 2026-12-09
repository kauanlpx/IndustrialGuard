# Industrial Guard

<<<<<<< HEAD
Plataforma para monitoramento industrial de ativos, ingestão de telemetria em tempo real, detecção automática de desvios e gestão de ordens de manutenção.

## Arquitetura

- **Backend (`backend/`)**: FastAPI + SQLAlchemy + JWT + métricas Prometheus (`/metrics`).
- **Frontend (`frontend/`)**: React + TypeScript + Vite (painel em tempo real com atualização a cada 3s, filtros, modais relacionais e gestão de conta).
- **Gateway (`backend/app/gateway.py`)**: Coleta de telemetria via **MQTT** (`ig/<sensor_id>/telemetry`) e **OPC UA** (`backend/opcua.json`).
- **Simuladores**: `backend/app/opcua_sim.py` (OPC UA) e `simulator/simulate.py` (HTTP REST).
- **Observabilidade (`infra/`)**: Prometheus (`:9090`) e Grafana (`:3000`).

## Configuração inicial

1. Copie `.env.example` para `.env`:
   ```bash
   cp .env.example .env
   ```
2. Edite `.env` antes da primeira inicialização e defina:
   - `SECRET_KEY`: chave aleatória com 32+ caracteres;
   - `BOOTSTRAP_ADMIN_EMAIL` e `BOOTSTRAP_ADMIN_PASSWORD`: e-mail e senha do administrador inicial;
   - `POSTGRES_PASSWORD` (alinhada com `DATABASE_URL`) e `GRAFANA_PASSWORD`.

## Executando com Docker Compose

```bash
docker compose up --build
```

Serviços disponíveis localmente (`127.0.0.1`):
- **Interface Web:** `http://localhost:5174`
- **API / Swagger Docs:** `http://localhost:8001/docs`
- **Grafana:** `http://localhost:3000`
- **Prometheus:** `http://localhost:9090`

## Alterando e-mail e senha

- **Pela interface (recomendado quando o banco já existe):** clique no cartão do usuário no rodapé do menu lateral para abrir **Credenciais de acesso** (`PATCH /api/v1/auth/me`), informe a senha atual e defina o novo nome, e-mail ou senha.
- **Via `.env` (em um banco novo):** o usuário inicial definido em `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` é criado apenas na primeira inicialização (quando a tabela `users` está vazia). Para recriar do zero em desenvolvimento: `docker compose down -v && docker compose up --build`.

## Fluxo operacional

1. Acesse `http://localhost:5174` e entre com suas credenciais.
2. Cadastre uma **Unidade industrial**.
3. Cadastre um **Equipamento** vinculando-o à unidade.
4. Cadastre um **Sensor** para o equipamento e defina limites mínimo e máximo.
5. Envie leituras por uma das opções:
   - **Manual pela interface:** aba **Telemetria** → **+ Nova medição**;
   - **Simulador HTTP:** `python simulator/simulate.py --api http://localhost:8001 --token <TOKEN> --sensor-id <SENSOR_ID>`;
   - **OPC UA / MQTT:** configure o mapeamento de nós em `backend/opcua.json` (e reinicie `gateway`) ou publique JSON `{"value": 72.5}` em `ig/<SENSOR_ID>/telemetry`.
6. Acompanhe os gráficos ao vivo na **Visão geral**, trate ocorrências em **Alertas** e abra ordens em **Manutenção**.

## Limites importantes

Este projeto é um MVP de software e **não** é certificado para segurança funcional ou controle direto de máquinas. Consulte [docs/SEGURANCA_E_LIMITES.md](docs/SEGURANCA_E_LIMITES.md) e [docs/OPERACAO.md](docs/OPERACAO.md) antes de qualquer uso em ambiente produtivo.
=======
**Plataforma de Monitoramento Industrial, Telemetria e Gestão de Manutenção.**

O Industrial Guard é uma aplicação desenvolvida para monitoramento e gerenciamento de equipamentos industriais, permitindo acompanhar informações operacionais, visualizar dados de sensores e identificar possíveis situações que exigem atenção ou manutenção.

A plataforma integra tecnologias de comunicação industrial, processamento de dados e visualização em dashboards, simulando um ambiente de monitoramento industrial conectado.

## Funcionalidades

- **Dashboard operacional:** visão geral do ambiente industrial e indicadores de operação.
- **Telemetria:** acompanhamento de dados de sensores, incluindo temperatura.
- **Monitoramento de equipamentos:** consulta de status e informações dos equipamentos.
- **Gestão de manutenção:** controle de ordens de serviço e prioridades.
- **Comunicação industrial:** integração com os protocolos MQTT e OPC UA.
- **Autenticação:** acesso individualizado e gerenciamento de credenciais.
- **Banco de dados:** armazenamento das informações utilizando PostgreSQL.
- **Monitoramento da infraestrutura:** integração com Prometheus e Grafana.

## Tecnologias utilizadas

### Backend
- Python
- FastAPI
- SQLAlchemy
- PostgreSQL

### Frontend
- React
- TypeScript
- Vite

### Comunicação industrial
- MQTT
- OPC UA
- Mosquitto

### Infraestrutura
- Docker
- Docker Compose
- Prometheus
- Grafana

## Arquitetura

O sistema é organizado em diferentes componentes:

1. **Frontend:** interface responsável pela visualização dos dados e interação com o usuário.
2. **Backend:** API responsável pelas regras de negócio, autenticação e processamento das informações.
3. **Banco de dados:** armazenamento de usuários, empresas, equipamentos, sensores e registros.
4. **MQTT:** comunicação baseada em publicação e assinatura de mensagens.
5. **OPC UA:** integração com dispositivos e sistemas industriais.
6. **Prometheus e Grafana:** monitoramento e visualização de métricas da infraestrutura.

## Como executar

O projeto utiliza Docker Compose para facilitar a inicialização dos serviços.

### Pré-requisitos

- Docker Desktop
- Docker Compose

### Inicialização

Clone o repositório:

```bash
git clone <URL_DO_REPOSITORIO>
```

Entre na pasta do projeto:

```bash
cd industrial-guard-completo
```

Configure as variáveis de ambiente utilizando o arquivo `.env.example` como referência e crie seu próprio arquivo `.env`.

Inicie os serviços:

```bash
docker compose up -d --build
```

Verifique os containers:

```bash
docker compose ps
```

### Acessos

| Serviço | Endereço |
|---|---|
| Frontend | http://localhost:5174 |
| Backend API | http://localhost:8001 |
| Documentação da API | http://localhost:8001/docs |

## Segurança

O projeto possui autenticação de usuários, validação de credenciais, proteção de configurações sensíveis por variáveis de ambiente e validações de dados recebidos pela API.

As credenciais devem ser configuradas localmente e nunca devem ser enviadas ao repositório.

## Objetivo do projeto

O objetivo do Industrial Guard é demonstrar como tecnologias de desenvolvimento de software podem ser aplicadas ao contexto da Indústria 4.0, conectando equipamentos, sensores e sistemas de monitoramento em uma única plataforma.

## Desenvolvimento

Projeto desenvolvido com foco em integração de sistemas, monitoramento industrial, comunicação entre dispositivos e desenvolvimento Full Stack.
>>>>>>> 595788cff311eab209e726a9ec2a651d215f4050
