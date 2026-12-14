const Cliente = require("../modelos/Cliente");
const Contador = require("../modelos/Contador");
const Equipos = require("../modelos/Equipos");
const EquipoStock = require("../modelos/EquipoStock");
const EqupoCanjes = require("../modelos/EqupoCanjes");

const Venta = require("../modelos/Venta");


// ==========================================
// 👤 CREAR CLIENTE (con referencia_dir)
// ==========================================
const crearCliente = async (req, res) => {
    const {
        nombre,
        apellido,
        dni,
        cuil,
        telefono,
        telefono2,
        email,
        direccion,
        referencia_dir,
        situacionCrediticia
    } = req.body;

    try {
        // ==========================================
        // VALIDAR CAMPOS OBLIGATORIOS
        // ==========================================
        if (!nombre || !apellido || !dni || !direccion) {
            return res.status(400).json({
                ok: false,
                message: 'Por favor, complete todos los campos obligatorios (nombre, apellido, dni, direccion).'
            });
        }

        // ==========================================
        // VALIDAR EMAIL (solo si viene)
        // ==========================================
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                ok: false,
                message: 'El formato del email no es válido.'
            });
        }

        // ==========================================
        // VALIDAR SITUACIÓN CREDITICIA (1-5)
        // ==========================================
        if (situacionCrediticia !== undefined && situacionCrediticia !== null && situacionCrediticia !== '') {
            const scoring = parseInt(situacionCrediticia, 10);
            if (isNaN(scoring) || scoring < 1 || scoring > 5) {
                return res.status(400).json({
                    ok: false,
                    message: 'La situación crediticia debe estar entre 1 y 5.'
                });
            }
        }

        // ==========================================
        // CONSTRUIR OBJETO CLIENTE (sin campos null)
        // ==========================================
        const datosCliente = {
            nombre,
            apellido,
            dni,
            direccion
        };

        // Solo agregar campos opcionales si tienen valor real
        if (cuil && cuil.trim() !== '') datosCliente.cuil = cuil.trim();
        if (telefono && telefono.trim() !== '') datosCliente.telefono = telefono.trim();
        if (telefono2 && telefono2.trim() !== '') datosCliente.telefono2 = telefono2.trim();
        if (email && email.trim() !== '') datosCliente.email = email.trim().toLowerCase();
        if (referencia_dir && referencia_dir.trim() !== '') datosCliente.referencia_dir = referencia_dir.trim();
        if (situacionCrediticia !== undefined && situacionCrediticia !== null && situacionCrediticia !== '') {
            datosCliente.situacionCrediticia = parseInt(situacionCrediticia, 10);
        }

        // ==========================================
        // CREAR CLIENTE
        // ==========================================
        const nuevoCliente = new Cliente(datosCliente);
        await nuevoCliente.save();

        return res.status(201).json({
            ok: true,
            message: 'Cliente creado exitosamente',
            data: nuevoCliente
        });

    } catch (error) {
        console.error('Error al crear cliente:', error);

        if (error.code === 11000) {
            const campoDuplicado = Object.keys(error.keyValue)[0];
            const mensajes = {
                dni: 'Ya existe un cliente con ese DNI',
                cuil: 'Ya existe un cliente con ese CUIL',
                email: 'Ya existe un cliente con ese email'
            };
            return res.status(409).json({
                ok: false,
                message: mensajes[campoDuplicado] || `El campo ${campoDuplicado} ya existe.`
            });
        }

        if (error.name === 'ValidationError') {
            const mensajes = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                ok: false,
                message: mensajes.join('. ')
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al crear cliente: ${error.message}`
        });
    }
};


// En tu controlador de backend
const buscarClientePorDni = async (req, res) => {
    try {

        const { dni } = req.params;

        if (!dni) {
            return res.status(400).json({
                ok: false,
                message: 'El DNI es obligatorio'
            });
        }

        const cliente = await Cliente.findOne({
            dni: dni.trim(),
            activo: true
        });

        if (!cliente) {
            return res.status(404).json({
                ok: false,
                message: 'Cliente no encontrado'
            });
        }

        return res.status(200).json({
            ok: true,
            message: 'Cliente encontrado',
            data: cliente
        });

    } catch (error) {
        console.error('Error al buscar cliente:', error);
        return res.status(500).json({
            ok: false,
            message: `Error al buscar cliente: ${error.message}`
        });
    }
};


const generarCuotas = ({ montoCuota, cantidadCuotas, fechaInicio, frecuencia }) => {
    const cuotas = [];
    let fechaActual = fechaInicio ? new Date(fechaInicio) : new Date();

    for (let i = 1; i <= cantidadCuotas; i++) {
        fechaActual = calcularProximaFecha(fechaActual, frecuencia, i);

        cuotas.push({
            numeroCuota: i,
            montoCuota: Number(montoCuota),
            metodoPago: null,
            fechaCobro: fechaActual,
            estado_cuota: 'pendiente',
            fechaCobrada: null,
            cobrador: {
                nombre: null
            },
            notas: []
        });
    }

    return cuotas;
};


const calcularProximaFecha = (fecha, frecuencia, numeroCuota) => {
    const nuevaFecha = new Date(fecha);

    switch (frecuencia) {
        case 'diario':
            nuevaFecha.setDate(nuevaFecha.getDate() + 1);
            break;

        case 'semanal':
            nuevaFecha.setDate(nuevaFecha.getDate() + 7);
            break;

        case 'quincenal':
            nuevaFecha.setDate(nuevaFecha.getDate() + 15);
            break;

        case 'mensual':
        default:
            nuevaFecha.setMonth(nuevaFecha.getMonth() + 1);
            nuevaFecha.setDate(10);
            break;
    }

    return nuevaFecha;
};


const generarNumeroContrato = async () => {
    try {
        // Busca el contador, si no existe lo crea en 1, si existe le suma 1
        // { new: true } devuelve el documento ya actualizado
        const contador = await Contador.findOneAndUpdate(
            { _id: 'contrato' },
            { $inc: { secuencia: 1 } },
            { new: true, upsert: true }
        );

        return contador.secuencia;
    } catch (error) {
        console.error('Error al generar número de contrato:', error);
        throw new Error('No se pudo generar el número de contrato');
    }
};


// ==========================================
// 📝 CREAR VENTA (Método Unificado)
// ==========================================
const crearVenta2 = async (req, res) => {
    try {
        const {
            tipoVenta,
            fechaRealizada,
            fechaEntrega,
            vendedor,
            localidad,
            cliente,
            producto,
            requiereGarante,
            garante,
            pagos,
            montoCuota,
            cantidadCuotas,
            frecuencia,
            cuotaEntrega,
            equipoCanje,
            equipoSeleccionado,
            descuentos,
            notas
        } = req.body;

        // ==========================================
        // 🕐 NORMALIZAR FECHA A ARGENTINA (UTC-3)
        // ==========================================
        const fechaRealizadaARG = fechaRealizada
            ? new Date(fechaRealizada + 'T00:00:00-03:00')
            : new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }));

        const fechaEntregaARG = fechaEntrega
            ? new Date(fechaEntrega + 'T00:00:00-03:00')
            : null;

        // ==========================================
        // 👉 NUEVA DIRECTIVA: Salto de mes condicional
        // Si la venta es el 27 o posterior, la primera cuota se salta un mes.
        // ==========================================
        const fechaInicioCuotas = new Date(fechaRealizadaARG);
        const diaDeLaVenta = fechaInicioCuotas.getDate();

        if (diaDeLaVenta >= 27) {
            fechaInicioCuotas.setMonth(fechaInicioCuotas.getMonth() + 1);
        }

        // ==========================================
        // VALIDACIONES BÁSICAS
        // ==========================================
        if (!tipoVenta || !cliente || !cliente.dni || !producto || !producto.nombre || !localidad) {
            return res.status(400).json({
                ok: false,
                message: 'Faltan campos obligatorios (tipoVenta, cliente.dni, producto.nombre, localidad)'
            });
        }

        const tiposValidos = ['contado', 'sistema1', 'sistema2', 'plan_canje', 'plan_canje_cuotas'];
        if (!tiposValidos.includes(tipoVenta)) {
            return res.status(400).json({
                ok: false,
                message: `Tipo de venta no válido. Debe ser: ${tiposValidos.join(', ')}`
            });
        }

        // ==========================================
        // VALIDAR / RESOLVER EQUIPO SELECCIONADO
        // ==========================================
        let equipoSeleccionadoInfo = null;

        if (equipoSeleccionado && equipoSeleccionado._id) {
            // Caso A: viene por _id (flujo normal del front con selector)
            equipoSeleccionadoInfo = await Equipos.findOne({
                _id: equipoSeleccionado._id,
                disponible: true
            });

            if (!equipoSeleccionadoInfo) {
                return res.status(400).json({
                    ok: false,
                    message: 'El equipo seleccionado ya no está disponible'
                });
            }
        } else if (producto.imei && tipoVenta !== 'sistema2') {
            // Caso B: viene solo producto.imei (carga manual) → validar contra Equipos
            // ⚠️ EXCEPCIÓN: sistema2 permite IMEI que no esté en stock (equipo a futuro)
            equipoSeleccionadoInfo = await Equipos.findOne({
                imei: producto.imei
            });

            if (!equipoSeleccionadoInfo) {
                return res.status(400).json({
                    ok: false,
                    message: `El IMEI ${producto.imei} no existe en el inventario de equipos.`
                });
            }

            if (!equipoSeleccionadoInfo.disponible) {
                return res.status(400).json({
                    ok: false,
                    message: `El equipo con IMEI ${producto.imei} no está disponible (ya fue vendido o reservado).`
                });
            }
        }
        // 👇 Caso C: sistema2 con producto.imei que no está en Equipos → se permite
        // (equipoSeleccionadoInfo queda null y se usa producto.valor)

        // ==========================================
        // BUSCAR O CREAR CLIENTE
        // ==========================================
        let clienteDB = await Cliente.findOne({ dni: cliente.dni });

        if (!clienteDB) {
            clienteDB = await Cliente.create({
                nombre: cliente.nombre,
                apellido: cliente.apellido,
                dni: cliente.dni,
                ...(cliente.telefono && { telefono: cliente.telefono }),
                ...(cliente.telefono2 && { telefono2: cliente.telefono2 }),
                ...(cliente.email && { email: cliente.email }),
                direccion: cliente.direccion || ''
            });
        }

        // ==========================================
        // 🚫 VALIDAR CONDUCTA DE PAGO DEL CLIENTE
        // ==========================================
        const ventasActivasCliente = await Venta.find({
            'cliente.dni': cliente.dni,
            estado: true,
            conducta_pago: { $in: ['atrasado', 'cobro judicial', 'caducado'] }
        });

        if (ventasActivasCliente.length > 0) {
            return res.status(400).json({
                ok: false,
                message: `El cliente tiene ventas en estado "${ventasActivasCliente[0].conducta_pago}". No se puede realizar una nueva venta hasta regularizar su situación.`
            });
        }

        // ==========================================
        // 🚫 VALIDAR IMEI DUPLICADO (solo si NO es plan de canje)
        // ==========================================
        const esPlanCanje = ['plan_canje', 'plan_canje_cuotas'].includes(tipoVenta);

        if (producto.imei && !esPlanCanje) {
            const imeiExistente = await Venta.findOne({
                'producto.imei': producto.imei,
                estado: true
            });

            if (imeiExistente) {
                return res.status(400).json({
                    ok: false,
                    message: `El IMEI ${producto.imei} ya está registrado en otra venta activa.`
                });
            }
        }

        // ==========================================
        // VALIDAR IMEI DEL EQUIPO CANJE (solo si ya es canje activo)
        // ==========================================
        if (equipoCanje?.imei && esPlanCanje) {
            const imeiCanjeExistente = await Equipos.findOne({
                imei: equipoCanje.imei,
                disponible: true,
                origen: 'canje'
            });

            if (imeiCanjeExistente) {
                return res.status(400).json({
                    ok: false,
                    message: `El equipo con IMEI ${equipoCanje.imei} ya está en stock como canje disponible.`
                });
            }
        }

        // ==========================================
        // VALIDACIONES POR TIPO DE VENTA
        // ==========================================
        let montoTotal = 0;
        let cuotasGeneradas = [];
        let frecuenciaCuota = null;

        switch (tipoVenta) {
            case 'contado':
                if (!pagos || pagos.length === 0) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Venta al contado requiere al menos un pago'
                    });
                }

                for (const pago of pagos) {
                    if (!pago.monto || !pago.metodo) {
                        return res.status(400).json({
                            ok: false,
                            message: 'Cada pago debe tener monto y método'
                        });
                    }
                }

                montoTotal = equipoSeleccionadoInfo?.precioVenta || producto.valor;
                frecuenciaCuota = null;
                break;

            case 'sistema1':
                if (!pagos || pagos.length === 0) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Sistema 1 requiere entrega inicial (pagos)'
                    });
                }

                if (!montoCuota || !cantidadCuotas) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Sistema 1 requiere montoCuota y cantidadCuotas'
                    });
                }

                cuotasGeneradas = generarCuotas({
                    montoCuota,
                    cantidadCuotas,
                    fechaInicio: fechaInicioCuotas,
                    frecuencia: frecuencia || 'mensual'
                });

                montoTotal = (montoCuota * cantidadCuotas) + (pagos.reduce((sum, p) => sum + p.monto, 0) || 0);
                frecuenciaCuota = frecuencia || 'mensual';
                break;

            case 'sistema2':
                if (!montoCuota || !cantidadCuotas) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Sistema 2 requiere montoCuota y cantidadCuotas'
                    });
                }

                cuotasGeneradas = generarCuotas({
                    montoCuota,
                    cantidadCuotas,
                    fechaInicio: fechaInicioCuotas,
                    frecuencia: frecuencia || 'mensual'
                });

                if (cuotasGeneradas.length > 0) {
                    cuotasGeneradas[0].estado_cuota = 'pagada';
                    cuotasGeneradas[0].fechaCobrada = fechaRealizadaARG;
                    cuotasGeneradas[0].metodoPago = 'efectivo';
                    cuotasGeneradas[0].montoPagado = montoCuota;
                    cuotasGeneradas[0].fechaCobro = fechaRealizadaARG;
                    cuotasGeneradas[0].cobrador = { nombre: vendedor || req.usuario?.nombre || 'Sistema' };
                }

                const cuotaEntregaNumero = parseInt(cuotaEntrega) || cantidadCuotas;

                if (cuotaEntregaNumero < 1 || cuotaEntregaNumero > cantidadCuotas) {
                    return res.status(400).json({
                        ok: false,
                        message: `La cuota de entrega debe estar entre 1 y ${cantidadCuotas}`
                    });
                }

                if (cuotasGeneradas[cuotaEntregaNumero - 1]) {
                    cuotasGeneradas[cuotaEntregaNumero - 1].notas = [
                        {
                            texto: `[ENTREGA] Equipo se entrega en esta cuota (Cuota ${cuotaEntregaNumero})`,
                            fecha: fechaRealizadaARG,
                            usuario: { nombre: vendedor || req.usuario?.nombre || 'Sistema' }
                        }
                    ];
                }

                montoTotal = montoCuota * cantidadCuotas;
                frecuenciaCuota = frecuencia || 'mensual';
                break;

            case 'plan_canje':
                if (!equipoCanje || !equipoCanje.valorTasado) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Plan canje requiere datos del equipo recibido y su valor tasado'
                    });
                }

                montoTotal = equipoSeleccionadoInfo?.precioVenta || producto.valor;
                frecuenciaCuota = null;
                break;

            case 'plan_canje_cuotas':
                if (!equipoCanje || !equipoCanje.valorTasado) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Plan canje + cuotas requiere datos del equipo recibido y su valor tasado'
                    });
                }

                if (!montoCuota || !cantidadCuotas) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Plan canje + cuotas requiere montoCuota y cantidadCuotas'
                    });
                }

                cuotasGeneradas = generarCuotas({
                    montoCuota,
                    cantidadCuotas,
                    fechaInicio: fechaInicioCuotas,
                    frecuencia: frecuencia || 'mensual'
                });

                // ⚠️ NO se marca la primera cuota como pagada (regla 4)

                montoTotal = equipoSeleccionadoInfo?.precioVenta || producto.valor;
                frecuenciaCuota = frecuencia || 'mensual';
                break;
        }

        // ==========================================
        // CALCULAR MONTO PAGADO INICIAL
        // ==========================================
        let montoPagadoInicial = 0;
        if (pagos && pagos.length > 0) {
            montoPagadoInicial = pagos.reduce((total, pago) => total + pago.monto, 0);
        }

        if (tipoVenta === 'sistema2' && cuotasGeneradas.length > 0) {
            montoPagadoInicial += cuotasGeneradas[0].montoCuota;
        }

        // 🆕 plan_canje_cuotas: el valor tasado cuenta como pago inicial
        if (tipoVenta === 'plan_canje_cuotas' && equipoCanje?.valorTasado) {
            montoPagadoInicial += equipoCanje.valorTasado;
        }

        // ==========================================
        // PROCESAR DESCUENTOS
        // ==========================================
        const descuentosProcesados = descuentos && Array.isArray(descuentos)
            ? descuentos
                .filter(d => d.monto > 0)
                .map(d => ({
                    monto: d.monto,
                    descripcion: d.descripcion?.trim() || 'Descuento sin descripción',
                    fecha: d.fecha ? new Date(d.fecha) : fechaRealizadaARG,
                    usuario: {
                        nombre: d.usuario?.nombre || req.usuario?.nombre || vendedor || 'Sistema'
                    }
                }))
            : [];

        const totalDescuentos = descuentosProcesados.reduce((sum, d) => sum + d.monto, 0);
        const montoTotalFinal = montoTotal - totalDescuentos;

        // ==========================================
        // CONSTRUIR DATOS DEL PRODUCTO
        // ==========================================
        const datosProducto = equipoSeleccionadoInfo ? {
            nombre: equipoSeleccionadoInfo.nombre,
            modelo: equipoSeleccionadoInfo.modelo || '',
            capacidad: equipoSeleccionadoInfo.capacidad || '',
            bateria: equipoSeleccionadoInfo.bateria || '',
            color: equipoSeleccionadoInfo.color || '',
            ...(equipoSeleccionadoInfo.imei && { imei: equipoSeleccionadoInfo.imei }),
            estado: equipoSeleccionadoInfo.estado || 'sellado',
            valor: equipoSeleccionadoInfo.precioVenta || producto.valor
        } : {
            nombre: producto.nombre,
            modelo: producto.modelo || '',
            capacidad: producto.capacidad || '',
            bateria: producto.bateria || '',
            color: producto.color || '',
            ...(producto.imei && { imei: producto.imei }),
            estado: producto.estado || 'sellado',
            valor: producto.valor
        };

        // ==========================================
        // 🔢 GENERAR NÚMERO DE CONTRATO
        // ==========================================
        const numeroContrato = await generarNumeroContrato();

        // ==========================================
        // CONSTRUIR OBJETO VENTA
        // ==========================================
        const datosVenta = {
            numeroContrato,
            tipoVenta,
            fechaRealizada: fechaRealizadaARG,
            fechaEntrega: fechaEntregaARG,
            vendedor: vendedor || '',
            localidad,
            frecuenciaCuota,
            cliente: {
                nombre: clienteDB.nombre,
                apellido: clienteDB.apellido,
                dni: clienteDB.dni,
                telefono: clienteDB.telefono || '',
                ...(clienteDB.telefono2 && { telefono2: clienteDB.telefono2 }),
                email: clienteDB.email || '',
                direccion: clienteDB.direccion || ''
            },
            producto: datosProducto,
            requiereGarante: requiereGarante || false,
            garante: requiereGarante && garante ? {
                nombre: garante.nombre || '',
                apellido: garante.apellido || '',
                dni: garante.dni || '',
                ...(garante.localidad && { localidad: garante.localidad }),
                ...(garante.cuil && { cuil: garante.cuil }),
                telefono: garante.telefono || '',
                relacion: garante.relacion || '',
                ocupacion: garante.ocupacion || '',
                ...(garante.telefono2 && { telefono2: garante.telefono2 }),
                ...(garante.email && { email: garante.email }),
                direccion: garante.direccion || ''
            } : {},
            pagos: pagos || [],
            descuentos: descuentosProcesados,
            cuotas: cuotasGeneradas,
            montoTotal: montoTotalFinal,
            montoPagado: montoPagadoInicial,
            notas: notas || [],
            conducta_pago: tipoVenta === 'contado' ? 'cancelado' : 'al dia',
            estado: true
        };

        const ventaGuardada = await Venta.create(datosVenta);

        // ==========================================
        // ACTUALIZAR EQUIPO SELECCIONADO (VENTA)
        // ==========================================
        if (equipoSeleccionadoInfo) {
            try {
                const notasActualizadas = [...(equipoSeleccionadoInfo.notas || [])];
                notasActualizadas.push({
                    texto: `[VENTA] Equipo vendido en venta #${ventaGuardada._id} (Contrato N° ${ventaGuardada.numeroContratoFormateado || numeroContrato}) - Cliente: ${clienteDB.nombre} ${clienteDB.apellido} (DNI: ${clienteDB.dni})`,
                    fecha: fechaRealizadaARG,
                    usuario: {
                        nombre: vendedor || req.usuario?.nombre || 'Sistema'
                    },
                    tipo: 'importante'
                });

                await Equipos.findByIdAndUpdate(
                    equipoSeleccionadoInfo._id,
                    {
                        disponible: false,
                        fechaVenta: fechaRealizadaARG,
                        ventaAsociada: ventaGuardada._id,
                        notas: notasActualizadas
                    }
                );
            } catch (errorUpdateEquipo) {
                await Venta.findByIdAndDelete(ventaGuardada._id);
                console.error('Error al actualizar equipo, venta eliminada:', errorUpdateEquipo);

                return res.status(500).json({
                    ok: false,
                    message: 'No se pudo actualizar el equipo seleccionado. Venta cancelada.'
                });
            }
        }

        // ==========================================
        // GUARDAR/REUTILIZAR EQUIPO CANJE SI APLICA
        // (plan_canje y plan_canje_cuotas)
        // ==========================================
        if (esPlanCanje && equipoCanje) {
            let equipoExistente = null;

            if (equipoCanje.imei) {
                equipoExistente = await Equipos.findOne({
                    imei: equipoCanje.imei
                });
            }

            if (equipoExistente) {
                console.log(`🔄 Reingresando equipo existente: ${equipoExistente.nombre} (IMEI: ${equipoExistente.imei})`);

                equipoExistente.origen = 'canje';
                equipoExistente.ventaOrigen = ventaGuardada._id;
                equipoExistente.nombre = equipoCanje.nombre || equipoExistente.nombre;
                equipoExistente.modelo = equipoCanje.modelo || equipoExistente.modelo || '';
                equipoExistente.capacidad = equipoCanje.capacidad || equipoExistente.capacidad || '';
                equipoExistente.color = equipoCanje.color || equipoExistente.color || '';
                equipoExistente.bateria = equipoCanje.bateria || equipoExistente.bateria || '';
                equipoExistente.estado = equipoCanje.estado || 'bueno';
                equipoExistente.valorTasado = equipoCanje.valorTasado;
                equipoExistente.localidad = localidad || equipoExistente.localidad || '';
                equipoExistente.precioCompra = 0;
                equipoExistente.precioVenta = 0;
                equipoExistente.proveedor = {};
                equipoExistente.fechaRecepcion = fechaRealizadaARG;
                equipoExistente.fechaVenta = null;
                equipoExistente.disponible = true;
                equipoExistente.ventaAsociada = null;

                equipoExistente.notas.push({
                    texto: `[REINGRESO POR CANJE] Equipo reingresado como canje en venta #${ventaGuardada._id} (Contrato N° ${ventaGuardada.numeroContratoFormateado || numeroContrato}). Valor tasado: $${equipoCanje.valorTasado}. Cliente anterior: ${clienteDB.nombre} ${clienteDB.apellido}`,
                    fecha: new Date(),
                    usuario: {
                        nombre: vendedor || req.usuario?.nombre || 'Sistema'
                    },
                    tipo: 'importante'
                });

                await equipoExistente.save();
            } else {
                console.log(`➕ Creando nuevo equipo canje: ${equipoCanje.nombre}`);

                const datosEquipoCanje = {
                    origen: 'canje',
                    ventaOrigen: ventaGuardada._id,
                    nombre: equipoCanje.nombre,
                    modelo: equipoCanje.modelo || '',
                    capacidad: equipoCanje.capacidad || '',
                    ...(equipoCanje.imei && { imei: equipoCanje.imei }),
                    color: equipoCanje.color || '',
                    bateria: equipoCanje.bateria || '',
                    estado: equipoCanje.estado || 'bueno',
                    valorTasado: equipoCanje.valorTasado,
                    localidad: localidad || '',
                    fechaIngreso: new Date(),
                    fechaRecepcion: fechaRealizadaARG,
                    disponible: true,
                    notas: [{
                        texto: `[INGRESO POR CANJE] Equipo ingresado como canje en venta #${ventaGuardada._id} (Contrato N° ${ventaGuardada.numeroContratoFormateado || numeroContrato}). Valor tasado: $${equipoCanje.valorTasado}. Cliente: ${clienteDB.nombre} ${clienteDB.apellido}`,
                        fecha: new Date(),
                        usuario: {
                            nombre: vendedor || req.usuario?.nombre || 'Sistema'
                        },
                        tipo: 'importante'
                    }]
                };

                await Equipos.create(datosEquipoCanje);
            }
        }

        return res.status(201).json({
            ok: true,
            message: 'Venta creada exitosamente',
            data: ventaGuardada
        });

    } catch (error) {
        console.error('Error al crear venta:', error);

        if (error.code === 11000) {
            const campo = Object.keys(error.keyValue)[0];
            const mensajes = {
                'producto.imei': 'Ya existe una venta con ese IMEI',
                'numeroContrato': 'Error de duplicado en número de contrato (reintentar)',
            };
            return res.status(409).json({
                ok: false,
                message: mensajes[campo] || `Ya existe un registro con ese ${campo}`
            });
        }

        if (error.name === 'ValidationError') {
            const mensajes = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                ok: false,
                message: mensajes.join('. ')
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al crear venta: ${error.message}`
        });
    }
};


// ==========================================
// 📝 CREAR VENTA 3 (Temporal - Reconecta canjes huérfanos + bloqueo)
// ==========================================
const crearVenta3 = async (req, res) => {
    try {
        const {
            tipoVenta,
            fechaRealizada,
            fechaEntrega,
            vendedor,
            localidad,
            cliente,
            producto,
            requiereGarante,
            garante,
            pagos,
            montoCuota,
            cantidadCuotas,
            frecuencia,
            cuotaEntrega,
            equipoCanje,
            equipoSeleccionado,
            descuentos,
            notas
        } = req.body;

        // ==========================================
        // 🕐 NORMALIZAR FECHA A ARGENTINA (UTC-3)
        // ==========================================
        const fechaRealizadaARG = fechaRealizada
            ? new Date(fechaRealizada + 'T00:00:00-03:00')
            : new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }));

        const fechaEntregaARG = fechaEntrega
            ? new Date(fechaEntrega + 'T00:00:00-03:00')
            : null;

        // ==========================================
        // 👉 NUEVA DIRECTIVA: Salto de mes condicional
        // ==========================================
        const fechaInicioCuotas = new Date(fechaRealizadaARG);
        const diaDeLaVenta = fechaInicioCuotas.getDate();

        if (diaDeLaVenta >= 27) {
            fechaInicioCuotas.setMonth(fechaInicioCuotas.getMonth() + 1);
        }

        // ==========================================
        // VALIDACIONES BÁSICAS
        // ==========================================
        if (!tipoVenta || !cliente || !cliente.dni || !producto || !producto.nombre || !localidad) {
            return res.status(400).json({
                ok: false,
                message: 'Faltan campos obligatorios (tipoVenta, cliente.dni, producto.nombre, localidad)'
            });
        }

        const tiposValidos = ['contado', 'sistema1', 'sistema2', 'plan_canje', 'plan_canje_cuotas'];
        if (!tiposValidos.includes(tipoVenta)) {
            return res.status(400).json({
                ok: false,
                message: `Tipo de venta no válido. Debe ser: ${tiposValidos.join(', ')}`
            });
        }

        // ==========================================
        // VALIDAR / RESOLVER EQUIPO SELECCIONADO
        // ==========================================
        let equipoSeleccionadoInfo = null;

        if (equipoSeleccionado && equipoSeleccionado._id) {
            equipoSeleccionadoInfo = await Equipos.findOne({
                _id: equipoSeleccionado._id,
                disponible: true
            });

            if (!equipoSeleccionadoInfo) {
                return res.status(400).json({
                    ok: false,
                    message: 'El equipo seleccionado ya no está disponible'
                });
            }
        } else if (producto.imei && tipoVenta !== 'sistema2') {
            equipoSeleccionadoInfo = await Equipos.findOne({
                imei: producto.imei
            });

            if (!equipoSeleccionadoInfo) {
                return res.status(400).json({
                    ok: false,
                    message: `El IMEI ${producto.imei} no existe en el inventario de equipos.`
                });
            }

            if (!equipoSeleccionadoInfo.disponible) {
                return res.status(400).json({
                    ok: false,
                    message: `El equipo con IMEI ${producto.imei} no está disponible (ya fue vendido o reservado).`
                });
            }
        }

        // ==========================================
        // BUSCAR O CREAR CLIENTE
        // ==========================================
        let clienteDB = await Cliente.findOne({ dni: cliente.dni });

        if (!clienteDB) {
            clienteDB = await Cliente.create({
                nombre: cliente.nombre,
                apellido: cliente.apellido,
                dni: cliente.dni,
                ...(cliente.telefono && { telefono: cliente.telefono }),
                ...(cliente.telefono2 && { telefono2: cliente.telefono2 }),
                ...(cliente.email && { email: cliente.email }),
                direccion: cliente.direccion || ''
            });
        }

        // ==========================================
        // 🚫 VALIDAR CONDUCTA DE PAGO DEL CLIENTE
        // ==========================================
        const ventasActivasCliente = await Venta.find({
            'cliente.dni': cliente.dni,
            estado: true,
            conducta_pago: { $in: ['atrasado', 'cobro judicial', 'caducado'] }
        });

        if (ventasActivasCliente.length > 0) {
            return res.status(400).json({
                ok: false,
                message: `El cliente tiene ventas en estado "${ventasActivasCliente[0].conducta_pago}". No se puede realizar una nueva venta hasta regularizar su situación.`
            });
        }

        // ==========================================
        // 🚫 VALIDAR IMEI DUPLICADO (solo si NO es plan de canje)
        // ==========================================
        const esPlanCanje = ['plan_canje', 'plan_canje_cuotas'].includes(tipoVenta);

        if (producto.imei && !esPlanCanje) {
            const imeiExistente = await Venta.findOne({
                'producto.imei': producto.imei,
                estado: true
            });

            if (imeiExistente) {
                return res.status(400).json({
                    ok: false,
                    message: `El IMEI ${producto.imei} ya está registrado en otra venta activa.`
                });
            }
        }

        // ==========================================
        // VALIDAR IMEI DEL EQUIPO CANJE
        // ==========================================
        if (equipoCanje?.imei && esPlanCanje) {
            const imeiCanjeExistente = await Equipos.findOne({
                imei: equipoCanje.imei,
                disponible: true,
                origen: 'canje'
            });

            if (imeiCanjeExistente) {
                return res.status(400).json({
                    ok: false,
                    message: `El equipo con IMEI ${equipoCanje.imei} ya está en stock como canje disponible.`
                });
            }
        }

        // ==========================================
        // VALIDACIONES POR TIPO DE VENTA
        // ==========================================
        let montoTotal = 0;
        let cuotasGeneradas = [];
        let frecuenciaCuota = null;

        switch (tipoVenta) {
            case 'contado':
                if (!pagos || pagos.length === 0) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Venta al contado requiere al menos un pago'
                    });
                }

                for (const pago of pagos) {
                    if (!pago.monto || !pago.metodo) {
                        return res.status(400).json({
                            ok: false,
                            message: 'Cada pago debe tener monto y método'
                        });
                    }
                }

                montoTotal = equipoSeleccionadoInfo?.precioVenta || producto.valor;
                frecuenciaCuota = null;
                break;

            case 'sistema1':
                if (!pagos || pagos.length === 0) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Sistema 1 requiere entrega inicial (pagos)'
                    });
                }

                if (!montoCuota || !cantidadCuotas) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Sistema 1 requiere montoCuota y cantidadCuotas'
                    });
                }

                cuotasGeneradas = generarCuotas({
                    montoCuota,
                    cantidadCuotas,
                    fechaInicio: fechaInicioCuotas,
                    frecuencia: frecuencia || 'mensual'
                });

                montoTotal = (montoCuota * cantidadCuotas) + (pagos.reduce((sum, p) => sum + p.monto, 0) || 0);
                frecuenciaCuota = frecuencia || 'mensual';
                break;

            case 'sistema2':
                if (!montoCuota || !cantidadCuotas) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Sistema 2 requiere montoCuota y cantidadCuotas'
                    });
                }

                cuotasGeneradas = generarCuotas({
                    montoCuota,
                    cantidadCuotas,
                    fechaInicio: fechaInicioCuotas,
                    frecuencia: frecuencia || 'mensual'
                });

                if (cuotasGeneradas.length > 0) {
                    cuotasGeneradas[0].estado_cuota = 'pagada';
                    cuotasGeneradas[0].fechaCobrada = fechaRealizadaARG;
                    cuotasGeneradas[0].metodoPago = 'efectivo';
                    cuotasGeneradas[0].montoPagado = montoCuota;
                    cuotasGeneradas[0].fechaCobro = fechaRealizadaARG;
                    cuotasGeneradas[0].cobrador = { nombre: vendedor || req.usuario?.nombre || 'Sistema' };
                }

                const cuotaEntregaNumero = parseInt(cuotaEntrega) || cantidadCuotas;

                if (cuotaEntregaNumero < 1 || cuotaEntregaNumero > cantidadCuotas) {
                    return res.status(400).json({
                        ok: false,
                        message: `La cuota de entrega debe estar entre 1 y ${cantidadCuotas}`
                    });
                }

                if (cuotasGeneradas[cuotaEntregaNumero - 1]) {
                    cuotasGeneradas[cuotaEntregaNumero - 1].notas = [
                        {
                            texto: `[ENTREGA] Equipo se entrega en esta cuota (Cuota ${cuotaEntregaNumero})`,
                            fecha: fechaRealizadaARG,
                            usuario: { nombre: vendedor || req.usuario?.nombre || 'Sistema' }
                        }
                    ];
                }

                montoTotal = montoCuota * cantidadCuotas;
                frecuenciaCuota = frecuencia || 'mensual';
                break;

            case 'plan_canje':
                if (!equipoCanje || !equipoCanje.valorTasado) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Plan canje requiere datos del equipo recibido y su valor tasado'
                    });
                }

                montoTotal = equipoSeleccionadoInfo?.precioVenta || producto.valor;
                frecuenciaCuota = null;
                break;

            case 'plan_canje_cuotas':
                if (!equipoCanje || !equipoCanje.valorTasado) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Plan canje + cuotas requiere datos del equipo recibido y su valor tasado'
                    });
                }

                if (!montoCuota || !cantidadCuotas) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Plan canje + cuotas requiere montoCuota y cantidadCuotas'
                    });
                }

                cuotasGeneradas = generarCuotas({
                    montoCuota,
                    cantidadCuotas,
                    fechaInicio: fechaInicioCuotas,
                    frecuencia: frecuencia || 'mensual'
                });

                montoTotal = (montoCuota * cantidadCuotas) + equipoCanje.valorTasado;
                frecuenciaCuota = frecuencia || 'mensual';
                break;
        }

        // ==========================================
        // CALCULAR MONTO PAGADO INICIAL
        // ==========================================
        let montoPagadoInicial = 0;
        if (pagos && pagos.length > 0) {
            montoPagadoInicial = pagos.reduce((total, pago) => total + pago.monto, 0);
        }

        if (tipoVenta === 'sistema2' && cuotasGeneradas.length > 0) {
            montoPagadoInicial += cuotasGeneradas[0].montoCuota;
        }

        if (tipoVenta === 'plan_canje_cuotas' && equipoCanje?.valorTasado) {
            montoPagadoInicial += equipoCanje.valorTasado;
        }

        // ==========================================
        // PROCESAR DESCUENTOS
        // ==========================================
        const descuentosProcesados = descuentos && Array.isArray(descuentos)
            ? descuentos
                .filter(d => d.monto > 0)
                .map(d => ({
                    monto: d.monto,
                    descripcion: d.descripcion?.trim() || 'Descuento sin descripción',
                    fecha: d.fecha ? new Date(d.fecha) : fechaRealizadaARG,
                    usuario: {
                        nombre: d.usuario?.nombre || req.usuario?.nombre || vendedor || 'Sistema'
                    }
                }))
            : [];

        const totalDescuentos = descuentosProcesados.reduce((sum, d) => sum + d.monto, 0);
        const montoTotalFinal = montoTotal - totalDescuentos;

        // ==========================================
        // CONSTRUIR DATOS DEL PRODUCTO
        // ==========================================
        const datosProducto = equipoSeleccionadoInfo ? {
            nombre: equipoSeleccionadoInfo.nombre,
            modelo: equipoSeleccionadoInfo.modelo || '',
            capacidad: equipoSeleccionadoInfo.capacidad || '',
            bateria: equipoSeleccionadoInfo.bateria || '',
            color: equipoSeleccionadoInfo.color || '',
            ...(equipoSeleccionadoInfo.imei && { imei: equipoSeleccionadoInfo.imei }),
            estado: equipoSeleccionadoInfo.estado || 'sellado',
            valor: equipoSeleccionadoInfo.precioVenta || producto.valor
        } : {
            nombre: producto.nombre,
            modelo: producto.modelo || '',
            capacidad: producto.capacidad || '',
            bateria: producto.bateria || '',
            color: producto.color || '',
            ...(producto.imei && { imei: producto.imei }),
            estado: producto.estado || 'sellado',
            valor: producto.valor
        };

        // ==========================================
        // 🔢 GENERAR NÚMERO DE CONTRATO
        // ==========================================
        const numeroContrato = await generarNumeroContrato();

        // ==========================================
        // CONSTRUIR OBJETO VENTA
        // ==========================================
        const datosVenta = {
            numeroContrato,
            tipoVenta,
            fechaRealizada: fechaRealizadaARG,
            fechaEntrega: fechaEntregaARG,
            vendedor: vendedor || '',
            localidad,
            frecuenciaCuota,
            cliente: {
                nombre: clienteDB.nombre,
                apellido: clienteDB.apellido,
                dni: clienteDB.dni,
                telefono: clienteDB.telefono || '',
                ...(clienteDB.telefono2 && { telefono2: clienteDB.telefono2 }),
                email: clienteDB.email || '',
                direccion: clienteDB.direccion || ''
            },
            producto: datosProducto,
            requiereGarante: requiereGarante || false,
            garante: requiereGarante && garante ? {
                nombre: garante.nombre || '',
                apellido: garante.apellido || '',
                dni: garante.dni || '',
                ...(garante.localidad && { localidad: garante.localidad }),
                ...(garante.cuil && { cuil: garante.cuil }),
                telefono: garante.telefono || '',
                relacion: garante.relacion || '',
                ocupacion: garante.ocupacion || '',
                ...(garante.telefono2 && { telefono2: garante.telefono2 }),
                ...(garante.email && { email: garante.email }),
                direccion: garante.direccion || ''
            } : {},
            pagos: pagos || [],
            descuentos: descuentosProcesados,
            cuotas: cuotasGeneradas,
            montoTotal: montoTotalFinal,
            montoPagado: montoPagadoInicial,
            notas: notas || [],
            conducta_pago: tipoVenta === 'contado' ? 'cancelado' : 'al dia',
            estado: true
        };

        const ventaGuardada = await Venta.create(datosVenta);

        // ==========================================
        // ACTUALIZAR EQUIPO SELECCIONADO (VENTA)
        // ==========================================
        if (equipoSeleccionadoInfo) {
            try {
                const notasActualizadas = [...(equipoSeleccionadoInfo.notas || [])];
                notasActualizadas.push({
                    texto: `[VENTA] Equipo vendido en venta #${ventaGuardada._id} (Contrato N° ${ventaGuardada.numeroContratoFormateado || numeroContrato}) - Cliente: ${clienteDB.nombre} ${clienteDB.apellido} (DNI: ${clienteDB.dni})`,
                    fecha: fechaRealizadaARG,
                    usuario: {
                        nombre: vendedor || req.usuario?.nombre || 'Sistema'
                    },
                    tipo: 'importante'
                });

                await Equipos.findByIdAndUpdate(
                    equipoSeleccionadoInfo._id,
                    {
                        disponible: false,
                        fechaVenta: fechaRealizadaARG,
                        ventaAsociada: ventaGuardada._id,
                        notas: notasActualizadas
                    }
                );
            } catch (errorUpdateEquipo) {
                await Venta.findByIdAndDelete(ventaGuardada._id);
                console.error('Error al actualizar equipo, venta eliminada:', errorUpdateEquipo);

                return res.status(500).json({
                    ok: false,
                    message: 'No se pudo actualizar el equipo seleccionado. Venta cancelada.'
                });
            }
        }

        // ==========================================
        // 🔄 GESTIÓN DE EQUIPO CANJE CON RECONEXIÓN
        // ==========================================
        if (esPlanCanje && equipoCanje) {
            let equipoExistente = null;

            if (equipoCanje.imei) {
                equipoExistente = await Equipos.findOne({ imei: equipoCanje.imei });
            }

            // 👇 PROCESAR BLOQUEO DEL EQUIPO CANJE
            const bloqueoCanje = equipoCanje.bloqueo || {};
            const tieneSistemaCanje = Boolean(bloqueoCanje.tieneSistema);
            const estaBloqueadoCanje = tieneSistemaCanje && Boolean(bloqueoCanje.estaBloqueado);
            const tipoBloqueoCanje = bloqueoCanje.tipo || null;
            const usuarioBloqueo = vendedor || req.usuario?.nombre || 'Sistema';

            if (equipoExistente) {
                // Validar que no esté vinculado a otra venta activa
                if (equipoExistente.ventaOrigen) {
                    const ventaVinculada = await Venta.findById(equipoExistente.ventaOrigen);

                    if (ventaVinculada && ventaVinculada.estado) {
                        await Venta.findByIdAndDelete(ventaGuardada._id);

                        return res.status(400).json({
                            ok: false,
                            message: `El equipo canje con IMEI ${equipoCanje.imei} ya está vinculado a la venta activa N° ${ventaVinculada.numeroContratoFormateado || ventaVinculada.numeroContrato}. No se puede reconectar.`
                        });
                    }
                }

                // Reconectar SOLO ventaOrigen
                console.log(`🔄 Reconectando equipo canje: ${equipoExistente.nombre} (IMEI: ${equipoExistente.imei})`);

                equipoExistente.ventaOrigen = ventaGuardada._id;

                // 👇 Actualizar bloqueo SOLO si viene en el payload
                if (equipoCanje.bloqueo) {
                    if (!equipoExistente.bloqueo) {
                        equipoExistente.bloqueo = {
                            tieneSistema: false,
                            estaBloqueado: false,
                            tipo: null,
                            fechaBloqueo: null,
                            bloqueadoPor: null
                        };
                    }

                    equipoExistente.bloqueo.tieneSistema = tieneSistemaCanje;
                    equipoExistente.bloqueo.tipo = tipoBloqueoCanje;
                    equipoExistente.bloqueo.estaBloqueado = estaBloqueadoCanje;

                    if (estaBloqueadoCanje && !equipoExistente.bloqueo.fechaBloqueo) {
                        equipoExistente.bloqueo.fechaBloqueo = new Date();
                        equipoExistente.bloqueo.bloqueadoPor = usuarioBloqueo;
                    } else if (!estaBloqueadoCanje) {
                        equipoExistente.bloqueo.fechaBloqueo = null;
                        equipoExistente.bloqueo.bloqueadoPor = null;
                    }

                    equipoExistente.markModified('bloqueo');
                }

                equipoExistente.notas.push({
                    texto: `[RECONEXIÓN POR CANJE] Equipo reconectado a venta #${ventaGuardada._id} (Contrato N° ${ventaGuardada.numeroContratoFormateado || numeroContrato}). Valor tasado: $${equipoCanje.valorTasado}. Cliente: ${clienteDB.nombre} ${clienteDB.apellido}`,
                    fecha: new Date(),
                    usuario: {
                        nombre: vendedor || req.usuario?.nombre || 'Sistema'
                    },
                    tipo: 'importante'
                });

                await equipoExistente.save();
            } else {
                console.log(`➕ Creando nuevo equipo canje: ${equipoCanje.nombre}`);

                const datosEquipoCanje = {
                    origen: 'canje',
                    ventaOrigen: ventaGuardada._id,
                    nombre: equipoCanje.nombre,
                    modelo: equipoCanje.modelo || '',
                    capacidad: equipoCanje.capacidad || '',
                    ...(equipoCanje.imei && { imei: equipoCanje.imei }),
                    color: equipoCanje.color || '',
                    bateria: equipoCanje.bateria || '',
                    estado: equipoCanje.estado || 'bueno',
                    valorTasado: equipoCanje.valorTasado,
                    localidad: localidad || '',
                    fechaIngreso: new Date(),
                    fechaRecepcion: fechaRealizadaARG,
                    disponible: true,
                    // 👇 BLOQUEO DEL EQUIPO CANJE
                    bloqueo: {
                        tieneSistema: tieneSistemaCanje,
                        estaBloqueado: estaBloqueadoCanje,
                        tipo: tipoBloqueoCanje,
                        fechaBloqueo: estaBloqueadoCanje ? new Date() : null,
                        bloqueadoPor: estaBloqueadoCanje ? usuarioBloqueo : null
                    },
                    notas: [{
                        texto: `[INGRESO POR CANJE] Equipo ingresado como canje en venta #${ventaGuardada._id} (Contrato N° ${ventaGuardada.numeroContratoFormateado || numeroContrato}). Valor tasado: $${equipoCanje.valorTasado}. Cliente: ${clienteDB.nombre} ${clienteDB.apellido}`,
                        fecha: new Date(),
                        usuario: {
                            nombre: vendedor || req.usuario?.nombre || 'Sistema'
                        },
                        tipo: 'importante'
                    }]
                };

                // 👇 Si viene bloqueado, agregar nota adicional
                if (estaBloqueadoCanje) {
                    datosEquipoCanje.notas.push({
                        texto: `🔒 EQUIPO CANJE INGRESADO BLOQUEADO (${tipoBloqueoCanje || 'sin tipo'}) | Por: ${usuarioBloqueo}`,
                        fecha: new Date(),
                        usuario: { nombre: usuarioBloqueo },
                        tipo: 'importante'
                    });
                } else if (tieneSistemaCanje) {
                    datosEquipoCanje.notas.push({
                        texto: `🔐 EQUIPO CANJE INGRESADO CON SISTEMA DE BLOQUEO (${tipoBloqueoCanje || 'sin tipo'}) | Estado: desbloqueado`,
                        fecha: new Date(),
                        usuario: { nombre: vendedor || req.usuario?.nombre || 'Sistema' },
                        tipo: 'general'
                    });
                }

                await Equipos.create(datosEquipoCanje);
            }
        }

        return res.status(201).json({
            ok: true,
            message: 'Venta creada exitosamente (modo reconexión)',
            data: ventaGuardada
        });

    } catch (error) {
        console.error('Error al crear venta 3:', error);

        if (error.code === 11000) {
            const campo = Object.keys(error.keyValue)[0];
            const mensajes = {
                'producto.imei': 'Ya existe una venta con ese IMEI',
                'numeroContrato': 'Error de duplicado en número de contrato (reintentar)',
            };
            return res.status(409).json({
                ok: false,
                message: mensajes[campo] || `Ya existe un registro con ese ${campo}`
            });
        }

        if (error.name === 'ValidationError') {
            const mensajes = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                ok: false,
                message: mensajes.join('. ')
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al crear venta 3: ${error.message}`
        });
    }
};

// ==========================================
// 🗑️ ELIMINAR VENTA (Hard Delete - Temporal)
// ==========================================
const eliminarVenta = async (req, res) => {
    try {
        const { id } = req.params;

        // ==========================================
        // VALIDACIONES
        // ==========================================
        if (!id) {
            return res.status(400).json({
                ok: false,
                message: 'El ID de la venta es obligatorio'
            });
        }

        // ==========================================
        // BUSCAR VENTA
        // ==========================================
        const venta = await Venta.findById(id);

        if (!venta) {
            return res.status(404).json({
                ok: false,
                message: 'Venta no encontrada'
            });
        }

        const esPlanCanje = ['plan_canje', 'plan_canje_cuotas'].includes(venta.tipoVenta);
        const resumen = {
            ventaId: venta._id,
            numeroContrato: venta.numeroContratoFormateado || venta.numeroContrato,
            tipoVenta: venta.tipoVenta,
            cliente: `${venta.cliente.nombre} ${venta.cliente.apellido}`,
            equiposLiberados: [],
            equiposCanjeDesvinculados: []
        };

        // ==========================================
        // 1. LIBERAR EQUIPO SELECCIONADO (origen stock)
        // ==========================================
        if (venta.producto?.imei) {
            const equipoVendido = await Equipos.findOne({ imei: venta.producto.imei });

            if (equipoVendido && equipoVendido.ventaAsociada?.toString() === venta._id.toString()) {
                await Equipos.findByIdAndUpdate(
                    equipoVendido._id,
                    {
                        disponible: true,
                        ventaAsociada: null,
                        fechaVenta: null
                    }
                );

                resumen.equiposLiberados.push({
                    imei: equipoVendido.imei,
                    nombre: equipoVendido.nombre,
                    origen: equipoVendido.origen
                });
            }
        }

        // ==========================================
        // 2. DESVINCULAR EQUIPOS CANJE (ventaOrigen → null)
        //    Sin tocar disponible ni ventaAsociada
        // ==========================================
        if (esPlanCanje) {
            const equiposCanje = await Equipos.find({ ventaOrigen: venta._id });

            for (const equipoCanje of equiposCanje) {
                await Equipos.findByIdAndUpdate(
                    equipoCanje._id,
                    { ventaOrigen: null }
                );

                resumen.equiposCanjeDesvinculados.push({
                    imei: equipoCanje.imei || 'sin IMEI',
                    nombre: equipoCanje.nombre,
                    disponible: equipoCanje.disponible
                });
            }
        }

        // ==========================================
        // 3. HARD DELETE DE LA VENTA
        // ==========================================
        await Venta.findByIdAndDelete(id);

        // ==========================================
        // RESPUESTA
        // ==========================================
        return res.status(200).json({
            ok: true,
            message: 'Venta eliminada definitivamente',
            data: resumen
        });

    } catch (error) {
        console.error('Error al eliminar venta:', error);

        if (error.name === 'CastError') {
            return res.status(400).json({
                ok: false,
                message: 'ID de venta inválido'
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al eliminar venta: ${error.message}`
        });
    }
};

// ==========================================
// ✏️ EDITAR VENTA (Temporal - Parcial)
// ==========================================
const editarVenta = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            localidad,
            fechaRealizada,
            fechaEntrega,
            vendedor,
            garante,
            pagos,
            cuotas,
            descuentos,
            documentacion,
            conducta_pago,
            estado
        } = req.body;

        // ==========================================
        // VALIDACIONES
        // ==========================================
        if (!id) {
            return res.status(400).json({
                ok: false,
                message: 'El ID de la venta es obligatorio'
            });
        }

        const venta = await Venta.findById(id);

        if (!venta) {
            return res.status(404).json({
                ok: false,
                message: 'Venta no encontrada'
            });
        }

        const fechaEdicionARG = new Date(new Date().toLocaleString('en-US', {
            timeZone: 'America/Argentina/Buenos_Aires'
        }));

        const usuarioEdicion = req.usuario?.nombre || vendedor || 'Sistema';

        // ==========================================
        // 1. LOCALIDAD (+ actualizar equipo por IMEI)
        // ==========================================
        if (localidad !== undefined && localidad.trim() !== '') {
            const localidadNueva = localidad.toLowerCase().trim();
            venta.localidad = localidadNueva;

            if (venta.producto?.imei) {
                const equipo = await Equipos.findOne({ imei: venta.producto.imei });
                if (equipo && equipo.localidad !== localidadNueva) {
                    await Equipos.findByIdAndUpdate(
                        equipo._id,
                        { localidad: localidadNueva }
                    );
                }
            }
        }

        // ==========================================
        // 2. FECHA REALIZADA
        // ==========================================
        if (fechaRealizada) {
            venta.fechaRealizada = new Date(fechaRealizada + 'T00:00:00-03:00');
        }

        // ==========================================
        // 3. FECHA ENTREGA (solo si ya la tenía)
        // ==========================================
        if (fechaEntrega !== undefined && venta.fechaEntrega) {
            venta.fechaEntrega = fechaEntrega
                ? new Date(fechaEntrega + 'T00:00:00-03:00')
                : null;
        }

        // ==========================================
        // 4. VENDEDOR
        // ==========================================
        if (vendedor !== undefined) {
            venta.vendedor = vendedor.trim();
        }

        // ==========================================
        // 5. GARANTE
        // ==========================================
        if (garante && typeof garante === 'object') {
            const camposGarante = [
                'nombre', 'apellido', 'dni', 'cuil',
                'telefono', 'telefono2', 'relacion',
                'ocupacion', 'email', 'direccion', 'localidad'
            ];

            camposGarante.forEach(campo => {
                if (garante[campo] !== undefined) {
                    venta.garante[campo] = garante[campo];
                }
            });

            venta.markModified('garante');
        }

        // ==========================================
        // 6. PAGOS
        // ==========================================
        if (pagos !== undefined) {
            if (!Array.isArray(pagos)) {
                return res.status(400).json({
                    ok: false,
                    message: 'pagos debe ser un array'
                });
            }

            for (const pago of pagos) {
                if (!pago.monto || !pago.metodo) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Cada pago debe tener monto y método'
                    });
                }
            }

            const pagosProcesados = pagos.map((pago, index) => {
                const pagoOriginal = venta.pagos?.[index];
                return {
                    monto: Number(pago.monto),
                    metodo: pago.metodo.trim(),
                    notas: pago.notas || pagoOriginal?.notas || [],
                    fecha: pago.fecha
                        ? new Date(pago.fecha)
                        : (pagoOriginal?.fecha || fechaEdicionARG)
                };
            });

            venta.pagos = pagosProcesados;
        }

        // ==========================================
        // 7. CUOTAS (solo montoCuota)
        // ==========================================
        if (cuotas !== undefined) {
            if (!Array.isArray(cuotas)) {
                return res.status(400).json({
                    ok: false,
                    message: 'cuotas debe ser un array'
                });
            }

            for (const c of cuotas) {
                if (!c.numeroCuota || c.montoCuota === undefined) {
                    return res.status(400).json({
                        ok: false,
                        message: 'Cada cuota debe tener numeroCuota y montoCuota'
                    });
                }

                if (isNaN(Number(c.montoCuota)) || Number(c.montoCuota) <= 0) {
                    return res.status(400).json({
                        ok: false,
                        message: `La cuota ${c.numeroCuota} tiene montoCuota inválido (debe ser > 0)`
                    });
                }
            }

            const cuotasEditadas = [];

            for (const cuotaData of cuotas) {
                const cuota = venta.cuotas.find(c => c.numeroCuota === Number(cuotaData.numeroCuota));

                if (!cuota) {
                    return res.status(400).json({
                        ok: false,
                        message: `La cuota ${cuotaData.numeroCuota} no existe en la venta`
                    });
                }

                const montoAnterior = cuota.montoCuota;
                const montoNuevo = Number(cuotaData.montoCuota);

                if (montoAnterior === montoNuevo) continue;

                cuota.montoCuota = montoNuevo;

                if (!cuota.notas) cuota.notas = [];
                cuota.notas.push({
                    texto: `[EDICIÓN MONTO] Monto anterior: $${montoAnterior.toLocaleString('es-AR')} → Monto nuevo: $${montoNuevo.toLocaleString('es-AR')} - Por: ${usuarioEdicion}`,
                    fecha: fechaEdicionARG,
                    usuario: { nombre: usuarioEdicion }
                });

                cuotasEditadas.push({
                    numeroCuota: cuota.numeroCuota,
                    montoAnterior,
                    montoNuevo
                });
            }

            if (cuotasEditadas.length > 0) {
                if (!venta.notas) venta.notas = [];
                venta.notas.push({
                    texto: `[EDICIÓN CUOTAS] Se modificó el monto de ${cuotasEditadas.length} cuota(s): ${cuotasEditadas.map(c => `#${c.numeroCuota}: $${c.montoAnterior.toLocaleString('es-AR')} → $${c.montoNuevo.toLocaleString('es-AR')}`).join(' | ')}`,
                    fecha: fechaEdicionARG,
                    tipo: 'importante',
                    usuario: { nombre: usuarioEdicion }
                });
            }
        }

        // ==========================================
        // 8. DESCUENTOS
        // ==========================================
        if (descuentos !== undefined) {
            if (!Array.isArray(descuentos)) {
                return res.status(400).json({
                    ok: false,
                    message: 'descuentos debe ser un array'
                });
            }

            venta.descuentos = descuentos
                .filter(d => d.monto > 0)
                .map(d => ({
                    monto: Number(d.monto),
                    descripcion: d.descripcion?.trim() || 'Descuento sin descripción',
                    fecha: d.fecha ? new Date(d.fecha) : fechaEdicionARG,
                    usuario: {
                        nombre: d.usuario?.nombre || 'Sistema'
                    }
                }));
        }

        // ==========================================
        // 9. DOCUMENTACIÓN
        // ==========================================
        if (documentacion && typeof documentacion === 'object') {
            if (documentacion.urlCarpeta !== undefined) {
                venta.documentacion.urlCarpeta = documentacion.urlCarpeta || null;
            }
            if (documentacion.notas !== undefined) {
                venta.documentacion.notas = documentacion.notas || null;
            }
            if (documentacion.subidoPor !== undefined) {
                venta.documentacion.subidoPor = documentacion.subidoPor || null;
            }
            if (documentacion.urlCarpeta && documentacion.urlCarpeta !== '') {
                venta.documentacion.fechaSubida = fechaEdicionARG;
            }

            venta.markModified('documentacion');
        }

        // ==========================================
        // 10. CONDUCTA DE PAGO
        // ==========================================
        if (conducta_pago !== undefined) {
            const conductasValidas = ['al dia', 'cancelado', 'refinanciado', 'atrasado', 'cobro judicial', 'caducado'];
            if (conductasValidas.includes(conducta_pago)) {
                venta.conducta_pago = conducta_pago;
            } else {
                return res.status(400).json({
                    ok: false,
                    message: `conducta_pago inválida. Debe ser: ${conductasValidas.join(', ')}`
                });
            }
        }

        // ==========================================
        // 11. ESTADO
        // ==========================================
        if (estado !== undefined && typeof estado === 'boolean') {
            venta.estado = estado;
        }

        // ==========================================
        // 12. RECALCULAR MONTO TOTAL
        //     (si se editaron cuotas → recalcular igual que crearVenta3)
        // ==========================================
        if (cuotas !== undefined && cuotas.length > 0) {
            let montoTotalRecalculado = 0;
            const totalDescuentos = (venta.descuentos || []).reduce((sum, d) => sum + d.monto, 0);

            if (venta.tipoVenta === 'sistema1') {
                // sistema1: (suma cuotas) + pagos
                const sumaCuotas = venta.cuotas.reduce((sum, c) => sum + (c.montoCuota || 0), 0);
                const sumaPagos = (venta.pagos || []).reduce((sum, p) => sum + p.monto, 0);
                montoTotalRecalculado = sumaCuotas + sumaPagos - totalDescuentos;

            } else if (venta.tipoVenta === 'sistema2') {
                // sistema2: suma cuotas
                const sumaCuotas = venta.cuotas.reduce((sum, c) => sum + (c.montoCuota || 0), 0);
                montoTotalRecalculado = sumaCuotas - totalDescuentos;

            } else if (venta.tipoVenta === 'plan_canje_cuotas') {
                // 👇 FIX: montoTotal = suma cuotas + valorTasado (igual que crearVenta3)
                const sumaCuotas = venta.cuotas.reduce((sum, c) => sum + (c.montoCuota || 0), 0);
                const equipoCanje = await Equipos.findOne({ ventaOrigen: venta._id });
                const valorTasado = equipoCanje?.valorTasado || 0;
                montoTotalRecalculado = sumaCuotas + valorTasado - totalDescuentos;
            }

            if (montoTotalRecalculado > 0) {
                venta.montoTotal = montoTotalRecalculado;
            }
        }

        // ==========================================
        // 13. RECALCULAR MONTO PAGADO
        // ==========================================
        let montoPagadoRecalculado = 0;

        if (venta.pagos && venta.pagos.length > 0) {
            montoPagadoRecalculado = venta.pagos.reduce((total, p) => total + p.monto, 0);
        }

        if (venta.tipoVenta === 'sistema2' && venta.cuotas?.length > 0) {
            const cuotaUno = venta.cuotas.find(c => c.numeroCuota === 1);
            if (cuotaUno && cuotaUno.estado_cuota === 'pagada') {
                montoPagadoRecalculado += cuotaUno.montoPagado || cuotaUno.montoCuota || 0;
            }
        }

        if (venta.tipoVenta === 'plan_canje_cuotas') {
            const equipoCanje = await Equipos.findOne({ ventaOrigen: venta._id });
            if (equipoCanje?.valorTasado) {
                montoPagadoRecalculado += equipoCanje.valorTasado;
            }
        }

        venta.montoPagado = montoPagadoRecalculado;

        // ==========================================
        // GUARDAR
        // ==========================================
        await venta.save();

        return res.status(200).json({
            ok: true,
            message: 'Venta editada exitosamente',
            data: venta
        });

    } catch (error) {
        console.error('Error al editar venta:', error);

        if (error.name === 'CastError') {
            return res.status(400).json({
                ok: false,
                message: 'ID de venta inválido'
            });
        }

        if (error.name === 'ValidationError') {
            const mensajes = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                ok: false,
                message: mensajes.join('. ')
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al editar venta: ${error.message}`
        });
    }
};

// ==========================================
// ➕ AGREGAR CUOTAS A UNA VENTA
// ==========================================
const agregarCuotasVenta = async (req, res) => {
    try {
        const { id } = req.params;
        const { cuotasNuevas, usuario } = req.body;

        // ==========================================
        // VALIDACIONES
        // ==========================================
        if (!id) {
            return res.status(400).json({
                ok: false,
                message: 'El ID de la venta es obligatorio'
            });
        }

        if (!Array.isArray(cuotasNuevas) || cuotasNuevas.length === 0) {
            return res.status(400).json({
                ok: false,
                message: 'Debe enviar al menos una cuota en cuotasNuevas'
            });
        }

        const venta = await Venta.findById(id);

        if (!venta) {
            return res.status(404).json({
                ok: false,
                message: 'Venta no encontrada'
            });
        }

        // Solo se pueden agregar cuotas a ventas que manejen cuotas
        const tiposConCuotas = ['sistema1', 'sistema2', 'plan_canje_cuotas'];
        if (!tiposConCuotas.includes(venta.tipoVenta)) {
            return res.status(400).json({
                ok: false,
                message: `No se pueden agregar cuotas a una venta de tipo "${venta.tipoVenta}". Solo aplica a: ${tiposConCuotas.join(', ')}`
            });
        }

        // Validar cada cuota nueva
        for (const c of cuotasNuevas) {
            if (c.montoCuota === undefined || isNaN(Number(c.montoCuota)) || Number(c.montoCuota) <= 0) {
                return res.status(400).json({
                    ok: false,
                    message: 'Cada cuota nueva debe tener montoCuota > 0'
                });
            }
        }

        const fechaEdicionARG = new Date(new Date().toLocaleString('en-US', {
            timeZone: 'America/Argentina/Buenos_Aires'
        }));

        const usuarioEdicion = usuario?.nombre || req.usuario?.nombre || 'Sistema';

        // ==========================================
        // CALCULAR SIGUIENTE NÚMERO DE CUOTA
        // ==========================================
        const maxNumero = venta.cuotas?.length > 0
            ? Math.max(...venta.cuotas.map(c => c.numeroCuota))
            : 0;

        // ==========================================
        // CALCULAR FECHAS DE COBRO
        // ==========================================
        const frecuencia = venta.frecuenciaCuota || 'mensual';

        let fechaBase;
        if (venta.cuotas?.length > 0) {
            const ultimaCuota = venta.cuotas.reduce((prev, current) =>
                (prev.numeroCuota > current.numeroCuota) ? prev : current
            );
            fechaBase = ultimaCuota.fechaCobro
                ? new Date(ultimaCuota.fechaCobro)
                : new Date(venta.fechaRealizada);
        } else {
            fechaBase = new Date(venta.fechaRealizada);
        }

        const sumarFrecuencia = (fecha, freq, veces = 1) => {
            const nueva = new Date(fecha);
            switch (freq) {
                case 'diario':
                    nueva.setDate(nueva.getDate() + veces);
                    break;
                case 'semanal':
                    nueva.setDate(nueva.getDate() + (7 * veces));
                    break;
                case 'quincenal':
                    nueva.setDate(nueva.getDate() + (15 * veces));
                    break;
                case 'mensual':
                default:
                    nueva.setMonth(nueva.getMonth() + veces);
                    break;
            }
            return nueva;
        };

        // ==========================================
        // CREAR LAS CUOTAS NUEVAS
        // ==========================================
        const cuotasCreadas = [];

        cuotasNuevas.forEach((c, index) => {
            const numeroCuota = maxNumero + index + 1;
            const montoCuota = Number(c.montoCuota);

            let fechaCobro;
            if (c.fechaCobro) {
                fechaCobro = new Date(c.fechaCobro + 'T00:00:00-03:00');
            } else {
                fechaCobro = sumarFrecuencia(fechaBase, frecuencia, index + 1);
            }

            const nuevaCuota = {
                numeroCuota,
                montoCuota,
                montoPagado: 0,
                recargos: [],
                metodoPago: null,
                notas: [{
                    texto: `[CUOTA AGREGADA] Cuota #${numeroCuota} creada con monto $${montoCuota.toLocaleString('es-AR')} - Por: ${usuarioEdicion}`,
                    fecha: fechaEdicionARG,
                    usuario: { nombre: usuarioEdicion }
                }],
                fechaCobro,
                estado_cuota: 'pendiente'
            };

            venta.cuotas.push(nuevaCuota);

            cuotasCreadas.push({
                numeroCuota,
                montoCuota,
                fechaCobro
            });
        });

        // ==========================================
        // NOTA GENERAL EN LA VENTA
        // ==========================================
        if (!venta.notas) venta.notas = [];
        venta.notas.push({
            texto: `[CUOTAS AGREGADAS] Se agregaron ${cuotasCreadas.length} cuota(s): ${cuotasCreadas.map(c => `#${c.numeroCuota}: $${c.montoCuota.toLocaleString('es-AR')}`).join(' | ')} - Por: ${usuarioEdicion}`,
            fecha: fechaEdicionARG,
            tipo: 'importante',
            usuario: { nombre: usuarioEdicion }
        });

        // ==========================================
        // RECALCULAR MONTO TOTAL
        // (misma lógica que crearVenta3)
        // ==========================================
        const totalDescuentos = (venta.descuentos || []).reduce((sum, d) => sum + d.monto, 0);

        if (venta.tipoVenta === 'sistema1') {
            // sistema1: (suma cuotas) + pagos
            const sumaCuotas = venta.cuotas.reduce((sum, c) => sum + (c.montoCuota || 0), 0);
            const sumaPagos = (venta.pagos || []).reduce((sum, p) => sum + p.monto, 0);
            venta.montoTotal = sumaCuotas + sumaPagos - totalDescuentos;

        } else if (venta.tipoVenta === 'sistema2') {
            // sistema2: suma cuotas
            const sumaCuotas = venta.cuotas.reduce((sum, c) => sum + (c.montoCuota || 0), 0);
            venta.montoTotal = sumaCuotas - totalDescuentos;

        } else if (venta.tipoVenta === 'plan_canje_cuotas') {
            // 👇 FIX: montoTotal = suma cuotas + valorTasado (igual que crearVenta3)
            const sumaCuotas = venta.cuotas.reduce((sum, c) => sum + (c.montoCuota || 0), 0);
            const equipoCanje = await Equipos.findOne({ ventaOrigen: venta._id });
            const valorTasado = equipoCanje?.valorTasado || 0;
            venta.montoTotal = sumaCuotas + valorTasado - totalDescuentos;
        }

        // ==========================================
        // RECALCULAR MONTO PAGADO
        // ==========================================
        let montoPagadoRecalculado = 0;

        if (venta.pagos && venta.pagos.length > 0) {
            montoPagadoRecalculado = venta.pagos.reduce((total, p) => total + p.monto, 0);
        }

        if (venta.tipoVenta === 'sistema2' && venta.cuotas?.length > 0) {
            const cuotaUno = venta.cuotas.find(c => c.numeroCuota === 1);
            if (cuotaUno && cuotaUno.estado_cuota === 'pagada') {
                montoPagadoRecalculado += cuotaUno.montoPagado || cuotaUno.montoCuota || 0;
            }
        }

        if (venta.tipoVenta === 'plan_canje_cuotas') {
            const equipoCanje = await Equipos.findOne({ ventaOrigen: venta._id });
            if (equipoCanje?.valorTasado) {
                montoPagadoRecalculado += equipoCanje.valorTasado;
            }
        }

        venta.montoPagado = montoPagadoRecalculado;

        // ==========================================
        // GUARDAR
        // ==========================================
        await venta.save();

        return res.status(201).json({
            ok: true,
            message: `${cuotasCreadas.length} cuota(s) agregada(s) exitosamente`,
            data: {
                ventaId: venta._id,
                cuotasCreadas,
                totalCuotas: venta.cuotas.length,
                montoTotalRecalculado: venta.montoTotal,
                montoPagadoRecalculado: venta.montoPagado
            }
        });

    } catch (error) {
        console.error('Error al agregar cuotas:', error);

        if (error.name === 'CastError') {
            return res.status(400).json({
                ok: false,
                message: 'ID de venta inválido'
            });
        }

        if (error.name === 'ValidationError') {
            const mensajes = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                ok: false,
                message: mensajes.join('. ')
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al agregar cuotas: ${error.message}`
        });
    }
};



module.exports = {
    crearCliente,
    buscarClientePorDni,

    crearVenta2,
    //metodos temporales
    crearVenta3,
    eliminarVenta,
    editarVenta,
    agregarCuotasVenta
};