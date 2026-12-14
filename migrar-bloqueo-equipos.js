// migrar-bloqueo-equipos.js
require('dotenv').config();
const mongoose = require('mongoose');
const Equipos = require('./modelos/Equipos');


// ==========================================
// CONFIGURACIÓN
// ==========================================
const BLOQUEO_DEFAULT = {
    tieneSistema: false,
    estaBloqueado: false,
    tipo: null,
    fechaBloqueo: null,
    bloqueadoPor: null
};

// 👇 Cambiá a false cuando quieras aplicar los cambios de verdad
const MODO_SIMULACION = false;

const migrarBloqueo = async () => {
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
        // 1. CONTAR EQUIPOS TOTALES
        // ==========================================
        const totalEquipos = await Equipos.countDocuments();
        console.log(`📦 Total de equipos en la DB: ${totalEquipos}\n`);

        // ==========================================
        // 2. CONTAR EQUIPOS SIN EL OBJETO BLOQUEO
        // ==========================================
        const sinBloqueo = await Equipos.countDocuments({
            $or: [
                { bloqueo: { $exists: false } },
                { bloqueo: null },
                { bloqueo: {} }  // objeto vacío también cuenta como "sin datos reales"
            ]
        });

        const conBloqueo = totalEquipos - sinBloqueo;

        console.log('==========================================');
        console.log('📊 DIAGNÓSTICO PREVIO');
        console.log('==========================================');
        console.log(`Equipos SIN bloqueo (a migrar):  ${sinBloqueo}`);
        console.log(`Equipos CON bloqueo (ya tienen): ${conBloqueo}`);
        console.log('==========================================\n');

        // ==========================================
        // 3. SI NO HAY NADA QUE MIGRAR
        // ==========================================
        if (sinBloqueo === 0) {
            console.log('✅ Todos los equipos ya tienen el objeto bloqueo. Nada que hacer.');
            await mongoose.disconnect();
            process.exit(0);
        }

        // ==========================================
        // 4. MODO SIMULACIÓN (solo muestra qué haría)
        // ==========================================
        if (MODO_SIMULACION) {
            console.log('🔍 MODO SIMULACIÓN ACTIVADO');
            console.log('   No se va a modificar nada en la DB.\n');

            // Mostrar los primeros 5 equipos que se van a migrar
            const muestra = await Equipos.find({
                $or: [
                    { bloqueo: { $exists: false } },
                    { bloqueo: null },
                    { bloqueo: {} }
                ]
            })
            .select('nombre imei origen')
            .limit(5)
            .lean();

            console.log('👀 Muestra de equipos que se migrarían (primeros 5):');
            muestra.forEach((e, i) => {
                console.log(`   ${i + 1}. ${e.nombre} | IMEI: ${e.imei || 'sin IMEI'} | Origen: ${e.origen}`);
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

        const resultado = await Equipos.updateMany(
            {
                $or: [
                    { bloqueo: { $exists: false } },
                    { bloqueo: null },
                    { bloqueo: {} }
                ]
            },
            {
                $set: { bloqueo: BLOQUEO_DEFAULT }
            }
        );

        // ==========================================
        // 6. VERIFICACIÓN POST-MIGRACIÓN
        // ==========================================
        const sinBloqueoDespues = await Equipos.countDocuments({
            $or: [
                { bloqueo: { $exists: false } },
                { bloqueo: null },
                { bloqueo: {} }
            ]
        });

        console.log('==========================================');
        console.log('✅ MIGRACIÓN COMPLETADA');
        console.log('==========================================');
        console.log(`Equipos encontrados:  ${resultado.matchedCount}`);
        console.log(`Equipos modificados:  ${resultado.modifiedCount}`);
        console.log(`Equipos sin bloqueo después: ${sinBloqueoDespues}`);
        console.log('==========================================\n');

        if (sinBloqueoDespues === 0) {
            console.log('🎉 ¡Todos los equipos tienen el objeto bloqueo!');
        } else {
            console.log(`⚠️  Quedaron ${sinBloqueoDespues} equipos sin migrar. Revisá.`);
        }

        await mongoose.disconnect();
        process.exit(0);

    } catch (error) {
        console.error('💥 Error en migración:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
};

migrarBloqueo();