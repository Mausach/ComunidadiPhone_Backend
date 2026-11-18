// diagnostico-imei.js
require('dotenv').config();
const mongoose = require('mongoose');
const Venta = require('./modelos/Venta');   // ajustá la ruta
const Equipo = require('./modelos/Equipos'); // ajustá la ruta


const diagnosticarIMEI = async () => {
    try {
        const uri = process.env.DB_CNN || process.env.MONGODB_URI || process.env.MONGO_URL;
        await mongoose.connect(uri);
        console.log('✅ Conectado a MongoDB\n');

        // ==========================================
        // 1. TRAER TODOS LOS IMEI DE EQUIPOS (cualquier origen)
        // ==========================================
        const equipos = await Equipo.find(
            { imei: { $nin: [null, ''] } },
            { imei: 1 }
        ).lean();

        const imeisEquipos = new Set(equipos.map(e => e.imei));

        console.log(`📦 Equipos totales con IMEI: ${imeisEquipos.size}\n`);

        // ==========================================
        // 2. TRAER VENTAS CON PRODUCTO.IMEI
        // ==========================================
        const ventas = await Venta.find(
            {
                estado: true,
                'producto.imei': { $nin: [null, ''] }
            },
            {
                'cliente.nombre': 1,
                'cliente.apellido': 1,
                'cliente.dni': 1,
                'producto.imei': 1,
                'producto.nombre': 1,
                'producto.modelo': 1,
                numeroContrato: 1,
                fechaRealizada: 1
            }
        ).lean();

        console.log(`🧾 Ventas con IMEI cargado: ${ventas.length}\n`);

        // ==========================================
        // 3. CRUZAR: VENTAS CUYO IMEI NO ESTÁ EN NINGÚN EQUIPO
        // ==========================================
        const ventasSinMatch = ventas.filter(v => !imeisEquipos.has(v.producto.imei));

        // ==========================================
        // 4. MOSTRAR RESULTADO
        // ==========================================
        console.log('==========================================');
        console.log('🔍 DIAGNÓSTICO IMEI');
        console.log('==========================================');
        console.log(`❌ Ventas con IMEI que NO existe en ningún equipo: ${ventasSinMatch.length}\n`);

        if (ventasSinMatch.length === 0) {
            console.log('✅ Todo en orden, todos los IMEI vendidos existen en la BD de equipos.');
        } else {
            ventasSinMatch.forEach((v, i) => {
                const cliente = `${v.cliente?.nombre || '?'} ${v.cliente?.apellido || '?'}`;
                const fecha = v.fechaRealizada
                    ? new Date(v.fechaRealizada).toLocaleDateString('es-AR')
                    : 'sin fecha';

                console.log(`--- ${i + 1} ---`);
                console.log(`👤 Cliente:    ${cliente} (DNI: ${v.cliente?.dni || 'N/A'})`);
                console.log(`📱 Producto:   ${v.producto?.nombre || '?'} ${v.producto?.modelo || ''}`);
                console.log(`🔢 IMEI:       ${v.producto.imei}`);
                console.log(`📄 Contrato:   ${v.numeroContrato || 'sin número'}`);
                console.log(`📅 Fecha:      ${fecha}`);
                console.log('');
            });
        }

        // ==========================================
        // 5. RESUMEN
        // ==========================================
        console.log('==========================================');
        console.log('📊 RESUMEN');
        console.log('==========================================');
        console.log(`Total ventas con IMEI:            ${ventas.length}`);
        console.log(`IMEI válidos (existen en equipos): ${ventas.length - ventasSinMatch.length}`);
        console.log(`IMEI huérfanos (sin match):        ${ventasSinMatch.length}`);
        console.log('==========================================');

        await mongoose.disconnect();
        process.exit(0);

    } catch (error) {
        console.error('💥 Error en diagnóstico:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
};

diagnosticarIMEI();