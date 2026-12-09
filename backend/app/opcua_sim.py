
import asyncio
import random
from asyncua import Server, ua

async def main():
    s = Server()
    await s.init()

    s.set_endpoint("opc.tcp://0.0.0.0:4840/ig/")

    ns = await s.register_namespace("industrial-guard")

    # Sensor da bomba centrífuga
    pump_node = await s.nodes.objects.add_variable(
        ua.NodeId("temperature", ns),
        "temperature",
        60.0
    )

    # Sensor do compressor
    compressor_node = await s.nodes.objects.add_variable(
        ua.NodeId("compressor_temperature", ns),
        "compressor_temperature",
        65.0
    )

    async with s:
        while True:
            await asyncio.sleep(3)

            pump_temp = round(random.uniform(55, 80), 2)
            compressor_temp = round(random.uniform(60, 95), 2)

            await pump_node.write_value(pump_temp)
            await compressor_node.write_value(compressor_temp)

            print(f"Bomba: {pump_temp} °C")
            print(f"Compressor: {compressor_temp} °C")

asyncio.run(main())
