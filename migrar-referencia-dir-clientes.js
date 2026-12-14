// migrar-referencia-dir-clientes.js
require('dotenv').config();
const mongoose = require('mongoose');
const Cliente = require('./modelos/Cliente');


// ==========================================
// CONFIGURACIÓN
// ==========================================
const VALOR_DEFAULT = '';   // string vacío
const MODO_SIMULACION = false;   // 👈 cambiar a false para aplicar

const migrarReferenciaDir = async () => {
    try {
        // ==========================================
        // CONEXIÓN
        // ==========================================
        const uri = process.env.DB_CNN
            || process.env.MONGODB_URI
            || process.env.MONGO_URL;

        if (!uri) {
            console.error('❌ No se encontró URI de MongoDB en .env');
            process.exit(1);
        }

        await mongoose.connect(uri);
        console.log('✅ Conectado a MongoDB\n');

        // ==========================================
        // 1. CONTAR CLIENTES TOTALES
        // ==========================================
        const totalClientes = await Cliente.countDocuments();
        console.log(`👥 Total de clientes en la DB: ${totalClientes}\n`);

        // ==========================================
        // 2. CONTAR CLIENTES SIN referencia_dir
        // ==========================================
        const sinReferencia = await Cliente.countDocuments({
            $or: [
                { referencia_dir: { $exists: false } },
                { referencia_dir: null }
            ]
        });

        const conReferencia = totalClientes - sinReferencia;

        console.log('==========================================');
        console.log('📊 DIAGNÓSTICO PREVIO');
        console.log('==========================================');
        console.log(`Clientes SIN referencia_dir (a migrar):  ${sinReferencia}`);
        console.log(`Clientes CON referencia_dir (ya tienen): ${conReferencia}`);
        console.log('==========================================\n');

        // ==========================================
        // 3. SI NO HAY NADA QUE MIGRAR
        // ==========================================
        if (sinReferencia === 0) {
            console.log('✅ Todos los clientes ya tienen el campo referencia_dir. Nada que hacer.');
            await mongoose.disconnect();
            process.exit(0);
        }

        // ==========================================
        // 4. MODO SIMULACIÓN
        // ==========================================
        if (MODO_SIMULACION) {
            console.log('🔍 MODO SIMULACIÓN ACTIVADO');
            console.log('   No se va a modificar nada en la DB.\n');

            const muestra = await Cliente.find({
                $or: [
                    { referencia_dir: { $exists: false } },
                    { referencia_dir: null }
                ]
            })
            .select('nombre apellido dni')
            .limit(5)
            .lean();

            console.log('👀 Muestra de clientes que se migrarían (primeros 5):');
            muestra.forEach((c, i) => {
                console.log(`   ${i + 1}. ${c.nombre} ${c.apellido} | DNI: ${c.dni}`);
            });

            console.log('\n==========================================');
            console.log('⚠️  Para aplicar los cambios:');
            console.log('   Cambiá MODO_SIMULACION = false y volvé a correr el script.');
            console.log('==========================================');

            await mongoose.disconnect();
            process.exit(0);
        }

        // ==========================================
        // 5. MIGRACIÓN REAL
        // ==========================================
        console.log('🚀 Aplicando migración...\n');

        const resultado = await Cliente.updateMany(
            {
                $or: [
                    { referencia_dir: { $exists: false } },
                    { referencia_dir: null }
                ]
            },
            {
                $set: { referencia_dir: VALOR_DEFAULT }
            }
        );

        // ==========================================
        // 6. VERIFICACIÓN POST-MIGRACIÓN
        // ==========================================
        const sinReferenciaDespues = await Cliente.countDocuments({
            $or: [
                { referencia_dir: { $exists: false } },
                { referencia_dir: null }
            ]
        });

        console.log('==========================================');
        console.log('✅ MIGRACIÓN COMPLETADA');
        console.log('==========================================');
        console.log(`Clientes encontrados:        ${resultado.matchedCount}`);
        console.log(`Clientes modificados:        ${resultado.modifiedCount}`);
        console.log(`Clientes sin referencia_dir después: ${sinReferenciaDespues}`);
        console.log('==========================================\n');

        if (sinReferenciaDespues === 0) {
            console.log('🎉 ¡Todos los clientes tienen el campo referencia_dir!');
        } else {
            console.log(`⚠️  Quedaron ${sinReferenciaDespues} clientes sin migrar. Revisá.`);
        }

        await mongoose.disconnect();
        process.exit(0);

    } catch (error) {
        console.error('💥 Error en migración:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
};

migrarReferenciaDir();