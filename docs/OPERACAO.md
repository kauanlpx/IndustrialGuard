# Operação da Plataforma

1. **Login**: acesse `http://localhost:5174` e autentique-se com o e-mail e a senha configurados no bootstrap (ou atualizados em **Credenciais de acesso** no rodapé da barra lateral).
2. **Unidades**: clique em **+ Nova unidade** para cadastrar a planta ou área industrial.
3. **Equipamentos**: clique em **+ Novo equipamento**, selecione a unidade desejada na lista e preencha nome, código interno e tipo.
4. **Sensores**: clique em **+ Novo sensor**, selecione o equipamento, informe tipo, unidade de medida e os limites mínimo/máximo que disparam alertas.
5. **Telemetria**: envie medições manualmente em **Telemetria → + Nova medição**, pelo simulador HTTP (`simulator/simulate.py`) ou via MQTT/OPC UA (`backend/opcua.json`).
6. **Visão geral (Tempo real)**: acompanhe KPIs, filtre sensores por estado (`Fora do limite`, `Normais`, `Sem sinal`), inspecione pontos no gráfico e atue diretamente sobre alertas abertos.
7. **Alertas e Manutenção**: reconheça/resolva ocorrências em **Alertas** ou clique em **Abrir OS** para criar uma ordem de serviço já vinculada ao equipamento e ao alerta.

Os dados operacionais são persistidos no PostgreSQL (ou SQLite em execução local sem Docker).
