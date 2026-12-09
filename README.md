# Industrial Guard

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
