// controllers/EquipoController.js

//const Equipo = require('../modelos/Equipo');
const Equipos = require('../modelos/Equipos');
const Venta = require('../modelos/Venta');

// ==========================================
// 📥 CARGAR EQUIPO AL STOCK (origen: 'stock')
// ==========================================
const cargarEquipo = async (req, res) => {
    try {
        const {
            nombre,
            modelo,
            capacidad,
            imei,
            color,
            bateria,
            serie,
            ios,
            accesorios,
            localidad,
            estado,
            precioCompra,
            precioVenta,
            proveedor,
            fechaIngreso,
            bloqueo,          // 👈 NUEVO
            notas
        } = req.body;

        // ==========================================
        // VALIDACIONES OBLIGATORIAS
        // ==========================================
        if (!nombre) {
            return res.status(400).json({
                ok: false,
                message: 'El nombre del equipo es obligatorio'
            });
        }

        if (!precioCompra || precioCompra <= 0) {
            return res.status(400).json({
                ok: false,
                message: 'El precio de compra debe ser mayor a 0'
            });
        }

        if (!precioVenta || precioVenta <= 0) {
            return res.status(400).json({
                ok: false,
                message: 'El precio de venta debe ser mayor a 0'
            });
        }

        // ==========================================
        // VALIDAR QUE PRECIO VENTA SEA MAYOR A COMPRA
        // ==========================================
        if (precioVenta <= precioCompra) {
            return res.status(400).json({
                ok: false,
                message: `El precio de venta ($${precioVenta}) debe ser mayor al precio de compra ($${precioCompra})`
            });
        }

        // ==========================================
        // VALIDAR IMEI (si viene)
        // ==========================================
        if (imei) {
            if (!/^\d{15}$/.test(imei)) {
                return res.status(400).json({
                    ok: false,
                    message: 'El IMEI debe tener 15 dígitos numéricos'
                });
            }

            const imeiExistente = await Equipos.findOne({
                imei: imei,
                disponible: true
            });

            if (imeiExistente) {
                return res.status(400).json({
                    ok: false,
                    message: `El IMEI ${imei} ya está registrado como "${imeiExistente.nombre}"`
                });
            }
        }

        // ==========================================
        // NORMALIZAR ACCESORIOS (array de strings)
        // ==========================================
        const accesoriosNormalizados = Array.isArray(accesorios)
            ? accesorios
                .map(a => (typeof a === 'string' ? a.trim() : ''))
                .filter(a => a.length > 0)
            : [];

        // ==========================================
        // 👇 NUEVO: PROCESAR BLOQUEO
        // ==========================================
        let bloqueoProcesado = {
            tieneSistema: false,
            estaBloqueado: false,
            tipo: null,
            fechaBloqueo: null,
            bloqueadoPor: null
        };

        if (bloqueo && typeof bloqueo === 'object') {
            // tieneSistema
            if (bloqueo.tieneSistema !== undefined) {
                bloqueoProcesado.tieneSistema = Boolean(bloqueo.tieneSistema);
            }

            // estaBloqueado (solo si tieneSistema es true)
            if (bloqueo.estaBloqueado !== undefined) {
                const quiereBloquear = Boolean(bloqueo.estaBloqueado);

                if (quiereBloquear && !bloqueoProcesado.tieneSistema) {
                    return res.status(400).json({
                        ok: false,
                        message: 'No se puede crear un equipo bloqueado sin sistema de bloqueo (tieneSistema: false)'
                    });
                }

                bloqueoProcesado.estaBloqueado = quiereBloquear;
            }

            // tipo
            if (bloqueo.tipo !== undefined) {
                bloqueoProcesado.tipo = bloqueo.tipo || null;
            }

            // Si se crea ya bloqueado, setear fecha y usuario
            if (bloqueoProcesado.estaBloqueado) {
                bloqueoProcesado.fechaBloqueo = new Date();
                bloqueoProcesado.bloqueadoPor = req.usuario?.nombre || 'Sistema';
            }
        }

        // ==========================================
        // PREPARAR DATOS
        // ==========================================
        const nuevoEquipo = new Equipos({
            origen: 'stock',
            nombre: nombre.trim(),
            modelo: modelo?.trim() || '',
            capacidad: capacidad?.trim() || '',
            imei: imei?.trim() || '',
            color: color?.trim() || '',
            bateria: bateria?.trim() || '',
            serie: serie?.trim() || '',
            ios: ios?.trim() || '',
            accesorios: accesoriosNormalizados,
            localidad: localidad?.trim().toLowerCase() || '',
            estado: estado || 'sellado',
            precioCompra,
            precioVenta,
            valorTasado: 0,
            proveedor: proveedor ? {
                nombre: proveedor.nombre?.trim() || '',
                telefono: proveedor.telefono?.trim() || '',
                email: proveedor.email?.trim() || '',
                factura: proveedor.factura?.trim() || ''
            } : {},
            fechaIngreso: fechaIngreso ? new Date(fechaIngreso) : new Date(),
            fechaRecepcion: null,
            fechaVenta: null,
            disponible: true,
            bloqueo: bloqueoProcesado,   // 👈 NUEVO
            ventaOrigen: null,
            ventaAsociada: null,
            notas: notas ? notas.map(nota => ({
                texto: nota.texto,
                fecha: nota.fecha || new Date(),
                usuario: {
                    nombre: nota.usuario?.nombre || req.usuario?.nombre || 'Sistema'
                },
                tipo: nota.tipo || 'general'
            })) : []
        });

        // ==========================================
        // 👇 NUEVO: NOTA AUTOMÁTICA SI SE CREA BLOQUEADO
        // ==========================================
        if (bloqueoProcesado.estaBloqueado) {
            nuevoEquipo.notas.push({
                texto: `🔒 EQUIPO CREADO BLOQUEADO (${bloqueoProcesado.tipo || 'sin tipo'}) | Por: ${bloqueoProcesado.bloqueadoPor}`,
                fecha: new Date(),
                usuario: { nombre: bloqueoProcesado.bloqueadoPor },
                tipo: 'importante'
            });
        } else if (bloqueoProcesado.tieneSistema) {
            nuevoEquipo.notas.push({
                texto: `🔐 EQUIPO CREADO CON SISTEMA DE BLOQUEO (${bloqueoProcesado.tipo || 'sin tipo'}) | Estado: desbloqueado`,
                fecha: new Date(),
                usuario: { nombre: req.usuario?.nombre || 'Sistema' },
                tipo: 'general'
            });
        }

        // ==========================================
        // GUARDAR
        // ==========================================
        await nuevoEquipo.save();

        return res.status(201).json({
            ok: true,
            message: 'Equipo cargado al stock exitosamente',
            data: nuevoEquipo
        });

    } catch (error) {
        console.error('Error al cargar equipo:', error);

        if (error.code === 11000) {
            return res.status(409).json({
                ok: false,
                message: 'Ya existe un equipo con ese IMEI en el sistema'
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al cargar equipo: ${error.message}`
        });
    }
};

// ==========================================
// 📥 CARGAR EQUIPO DE CANJE (origen: 'canje')
// ==========================================
const cargarEquipoCanje = async (req, res) => {
    try {
        const {
            nombre,
            modelo,
            capacidad,      // 👉 NUEVO
            imei,
            color,
            bateria,
            localidad,
            estado,
            valorTasado,
            ventaOrigen,
            fechaRecepcion,
            notas
        } = req.body;

        // ==========================================
        // VALIDACIONES OBLIGATORIAS
        // ==========================================
        if (!nombre) {
            return res.status(400).json({
                ok: false,
                message: 'El nombre del equipo es obligatorio'
            });
        }

        if (!valorTasado || valorTasado <= 0) {
            return res.status(400).json({
                ok: false,
                message: 'El valor tasado debe ser mayor a 0'
            });
        }

        if (!ventaOrigen) {
            return res.status(400).json({
                ok: false,
                message: 'La venta de origen es obligatoria para un equipo de canje'
            });
        }

        // ==========================================
        // VALIDAR IMEI (si viene)
        // ==========================================
        if (imei) {
            if (!/^\d{15}$/.test(imei)) {
                return res.status(400).json({
                    ok: false,
                    message: 'El IMEI debe tener 15 dígitos numéricos'
                });
            }

            const imeiExistente = await Equipos.findOne({ 
                imei: imei,
                disponible: true 
            });

            if (imeiExistente) {
                return res.status(400).json({
                    ok: false,
                    message: `El IMEI ${imei} ya está registrado como "${imeiExistente.nombre}"`
                });
            }
        }

        // ==========================================
        // PREPARAR DATOS
        // ==========================================
        const nuevoEquipo = new Equipos({
            origen: 'canje',  // 👉 Diferenciador
            nombre: nombre.trim(),
            modelo: modelo?.trim() || '',
            capacidad: capacidad?.trim() || '',
            imei: imei?.trim() || '',
            color: color?.trim() || '',
            bateria: bateria?.trim() || '',
            localidad: localidad?.trim().toLowerCase() || '',
            estado: estado || 'bueno',
            precioCompra: 0,
            precioVenta: 0,
            valorTasado,
            proveedor: {},
            fechaIngreso: new Date(),
            fechaRecepcion: fechaRecepcion ? new Date(fechaRecepcion) : new Date(),
            fechaVenta: null,
            disponible: true,
            ventaOrigen,
            ventaAsociada: null,
            notas: notas ? notas.map(nota => ({
                texto: nota.texto,
                fecha: nota.fecha || new Date(),
                usuario: {
                    nombre: nota.usuario?.nombre || req.usuario?.nombre || 'Sistema'
                },
                tipo: nota.tipo || 'general'
            })) : []
        });

        // ==========================================
        // GUARDAR
        // ==========================================
        await nuevoEquipo.save();

        return res.status(201).json({
            ok: true,
            message: 'Equipo de canje cargado exitosamente',
            data: nuevoEquipo
        });

    } catch (error) {
        console.error('Error al cargar equipo de canje:', error);

        if (error.code === 11000) {
            return res.status(409).json({
                ok: false,
                message: 'Ya existe un equipo con ese IMEI en el sistema'
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al cargar equipo de canje: ${error.message}`
        });
    }
};

// ==========================================
// ✏️ EDITAR EQUIPO (con historial automático + bloqueo + equipos vendidos)
// ==========================================
const editarEquipo = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            nombre,
            modelo,
            capacidad,
            imei,
            color,
            bateria,
            serie,
            ios,
            accesorios,
            localidad,
            estado,
            precioCompra,
            precioVenta,
            valorTasado,
            proveedor,
            disponible,
            bloqueo,
            notas,
            agregarNota
        } = req.body;

        // ==========================================
        // BUSCAR EQUIPO
        // ==========================================
        const equipo = await Equipos.findById(id);

        if (!equipo) {
            return res.status(404).json({
                ok: false,
                message: 'Equipo no encontrado'
            });
        }

        // ==========================================
        // 👇 VALIDAR EQUIPO VENDIDO (solo campos permitidos)
        // ==========================================
        const esEquipoVendido = equipo.ventaAsociada && equipo.fechaVenta;

        if (esEquipoVendido) {
            const camposPermitidos = ['bloqueo', 'notas', 'agregarNota', 'estado'];
            const camposEnviados = Object.keys(req.body);
            const camposNoPermitidos = camposEnviados.filter(c => !camposPermitidos.includes(c));

            if (camposNoPermitidos.length > 0) {
                return res.status(400).json({
                    ok: false,
                    message: `Equipo ya vendido: solo se permite editar bloqueo, notas y estado. Campos no permitidos: ${camposNoPermitidos.join(', ')}`
                });
            }
        }

        // ==========================================
        // VALIDAR PRECIOS (solo stock y NO vendido)
        // ==========================================
        if (!esEquipoVendido && equipo.origen === 'stock' && (precioCompra !== undefined || precioVenta !== undefined)) {
            let nuevoPrecioCompra = precioCompra !== undefined ? precioCompra : equipo.precioCompra;
            let nuevoPrecioVenta = precioVenta !== undefined ? precioVenta : equipo.precioVenta;

            if (precioCompra !== undefined && precioCompra <= 0) {
                return res.status(400).json({
                    ok: false,
                    message: 'El precio de compra debe ser mayor a 0'
                });
            }

            if (precioVenta !== undefined && precioVenta <= 0) {
                return res.status(400).json({
                    ok: false,
                    message: 'El precio de venta debe ser mayor a 0'
                });
            }

            if (nuevoPrecioVenta <= nuevoPrecioCompra) {
                return res.status(400).json({
                    ok: false,
                    message: `El precio de venta ($${nuevoPrecioVenta}) debe ser mayor al precio de compra ($${nuevoPrecioCompra})`
                });
            }
        }

        // ==========================================
        // VALIDAR IMEI (si se actualiza y NO está vendido)
        // ==========================================
        if (!esEquipoVendido && imei && imei !== equipo.imei) {
            if (!/^\d{15}$/.test(imei)) {
                return res.status(400).json({
                    ok: false,
                    message: 'El IMEI debe tener 15 dígitos numéricos'
                });
            }

            const imeiExistente = await Equipos.findOne({
                imei: imei,
                _id: { $ne: id },
                disponible: true
            });

            if (imeiExistente) {
                return res.status(400).json({
                    ok: false,
                    message: `El IMEI ${imei} ya está registrado en otro equipo`
                });
            }
        }

        // ==========================================
        // ACUMULADOR DE CAMBIOS PARA NOTA
        // ==========================================
        const cambiosParaNota = [];
        const camposActualizados = {};

        const formatearValor = (valor) => {
            if (valor === null || valor === undefined || valor === '') return 'vacío';
            if (Array.isArray(valor)) return valor.length > 0 ? valor.join(', ') : 'vacío';
            if (typeof valor === 'number') return valor.toLocaleString('es-AR');
            return String(valor);
        };

        // ==========================================
        // ACTUALIZAR DATOS BÁSICOS (solo si NO está vendido)
        // ==========================================
        if (!esEquipoVendido) {
            if (nombre && nombre.trim() !== equipo.nombre) {
                cambiosParaNota.push(`nombre: "${equipo.nombre}" → "${nombre.trim()}"`);
                equipo.nombre = nombre.trim();
                camposActualizados.nombre = nombre.trim();
            }

            if (modelo !== undefined && (modelo?.trim() || '') !== equipo.modelo) {
                cambiosParaNota.push(`modelo: "${equipo.modelo || 'vacío'}" → "${modelo?.trim() || 'vacío'}"`);
                equipo.modelo = modelo?.trim() || '';
                camposActualizados.modelo = equipo.modelo;
            }

            if (capacidad !== undefined && (capacidad?.trim() || '') !== equipo.capacidad) {
                cambiosParaNota.push(`capacidad: "${equipo.capacidad || 'vacío'}" → "${capacidad?.trim() || 'vacío'}"`);
                equipo.capacidad = capacidad?.trim() || '';
                camposActualizados.capacidad = equipo.capacidad;
            }

            if (imei && imei.trim() !== equipo.imei) {
                cambiosParaNota.push(`IMEI: "${equipo.imei || 'vacío'}" → "${imei.trim()}"`);
                equipo.imei = imei.trim();
                camposActualizados.imei = imei.trim();
            }

            if (color !== undefined && (color?.trim() || '') !== equipo.color) {
                cambiosParaNota.push(`color: "${equipo.color || 'vacío'}" → "${color?.trim() || 'vacío'}"`);
                equipo.color = color?.trim() || '';
                camposActualizados.color = equipo.color;
            }

            if (bateria !== undefined && (bateria?.trim() || '') !== equipo.bateria) {
                cambiosParaNota.push(`batería: "${equipo.bateria || 'vacío'}" → "${bateria?.trim() || 'vacío'}"`);
                equipo.bateria = bateria?.trim() || '';
                camposActualizados.bateria = equipo.bateria;
            }

            if (serie !== undefined && (serie?.trim() || '') !== equipo.serie) {
                cambiosParaNota.push(`serie: "${equipo.serie || 'vacío'}" → "${serie?.trim() || 'vacío'}"`);
                equipo.serie = serie?.trim() || '';
                camposActualizados.serie = equipo.serie;
            }

            if (ios !== undefined && (ios?.trim() || '') !== equipo.ios) {
                cambiosParaNota.push(`iOS: "${equipo.ios || 'vacío'}" → "${ios?.trim() || 'vacío'}"`);
                equipo.ios = ios?.trim() || '';
                camposActualizados.ios = equipo.ios;
            }

            if (accesorios !== undefined) {
                const accesoriosNuevos = Array.isArray(accesorios)
                    ? accesorios
                        .map(a => (typeof a === 'string' ? a.trim() : ''))
                        .filter(a => a.length > 0)
                    : [];

                const accesoriosAnteriores = equipo.accesorios || [];

                if (JSON.stringify(accesoriosNuevos) !== JSON.stringify(accesoriosAnteriores)) {
                    cambiosParaNota.push(`accesorios: [${formatearValor(accesoriosAnteriores)}] → [${formatearValor(accesoriosNuevos)}]`);
                    equipo.accesorios = accesoriosNuevos;
                    camposActualizados.accesorios = accesoriosNuevos;
                }
            }

            if (localidad !== undefined) {
                const localidadNueva = localidad?.trim().toLowerCase() || '';
                if (localidadNueva !== equipo.localidad) {
                    cambiosParaNota.push(`localidad: "${equipo.localidad || 'vacío'}" → "${localidadNueva || 'vacío'}"`);
                    equipo.localidad = localidadNueva;
                    camposActualizados.localidad = localidadNueva;
                }
            }

            if (precioCompra !== undefined && equipo.origen === 'stock' && precioCompra !== equipo.precioCompra) {
                cambiosParaNota.push(`precioCompra: $${formatearValor(equipo.precioCompra)} → $${formatearValor(precioCompra)}`);
                equipo.precioCompra = precioCompra;
                camposActualizados.precioCompra = precioCompra;
            }

            if (precioVenta !== undefined && equipo.origen === 'stock' && precioVenta !== equipo.precioVenta) {
                cambiosParaNota.push(`precioVenta: $${formatearValor(equipo.precioVenta)} → $${formatearValor(precioVenta)}`);
                equipo.precioVenta = precioVenta;
                camposActualizados.precioVenta = precioVenta;
            }

            if (valorTasado !== undefined && equipo.origen === 'canje' && valorTasado !== equipo.valorTasado) {
                cambiosParaNota.push(`valorTasado: $${formatearValor(equipo.valorTasado)} → $${formatearValor(valorTasado)}`);
                equipo.valorTasado = valorTasado;
                camposActualizados.valorTasado = valorTasado;
            }

            if (disponible !== undefined && disponible !== equipo.disponible) {
                cambiosParaNota.push(`disponible: ${equipo.disponible} → ${disponible}`);
                equipo.disponible = disponible;
                camposActualizados.disponible = disponible;
            }

            // Actualizar proveedor (solo stock)
            if (proveedor && equipo.origen === 'stock') {
                const camposProveedor = ['nombre', 'telefono', 'email', 'factura'];

                camposProveedor.forEach(campo => {
                    if (proveedor[campo] !== undefined) {
                        const valorAnterior = equipo.proveedor?.[campo] || '';
                        const valorNuevo = proveedor[campo]?.trim() || '';

                        if (valorAnterior !== valorNuevo) {
                            cambiosParaNota.push(`proveedor.${campo}: "${valorAnterior || 'vacío'}" → "${valorNuevo || 'vacío'}"`);

                            if (!equipo.proveedor) equipo.proveedor = {};
                            equipo.proveedor[campo] = valorNuevo;
                        }
                    }
                });

                camposActualizados.proveedor = equipo.proveedor;
            }
        }

        // ==========================================
        // ESTADO (permitido siempre, incluso vendido)
        // ==========================================
        if (estado && estado !== equipo.estado) {
            cambiosParaNota.push(`estado: "${equipo.estado}" → "${estado}"`);
            equipo.estado = estado;
            camposActualizados.estado = estado;
        }

        // ==========================================
        // MANEJO DEL BLOQUEO (permitido siempre)
        // ==========================================
        if (bloqueo && typeof bloqueo === 'object') {
            if (!equipo.bloqueo) {
                equipo.bloqueo = {
                    tieneSistema: false,
                    estaBloqueado: false,
                    tipo: null,
                    fechaBloqueo: null,
                    bloqueadoPor: null
                };
            }

            // --- tieneSistema ---
            if (bloqueo.tieneSistema !== undefined) {
                const tieneSistemaAnterior = equipo.bloqueo.tieneSistema;
                const tieneSistemaNuevo = Boolean(bloqueo.tieneSistema);

                if (tieneSistemaAnterior !== tieneSistemaNuevo) {
                    cambiosParaNota.push(`bloqueo.tieneSistema: ${tieneSistemaAnterior} → ${tieneSistemaNuevo}`);
                    equipo.bloqueo.tieneSistema = tieneSistemaNuevo;

                    if (!tieneSistemaNuevo && equipo.bloqueo.estaBloqueado) {
                        cambiosParaNota.push(`bloqueo.estaBloqueado: true → false (forzado al quitar sistema)`);
                        equipo.bloqueo.estaBloqueado = false;
                        equipo.bloqueo.fechaBloqueo = null;
                        equipo.bloqueo.bloqueadoPor = null;
                    }
                }
            }

            // --- estaBloqueado ---
            if (bloqueo.estaBloqueado !== undefined) {
                const estaBloqueadoAnterior = equipo.bloqueo.estaBloqueado;
                const estaBloqueadoNuevo = Boolean(bloqueo.estaBloqueado);

                if (estaBloqueadoNuevo && !equipo.bloqueo.tieneSistema) {
                    return res.status(400).json({
                        ok: false,
                        message: 'No se puede bloquear un equipo que no tiene sistema de bloqueo (tieneSistema: false)'
                    });
                }

                if (estaBloqueadoAnterior !== estaBloqueadoNuevo) {
                    equipo.bloqueo.estaBloqueado = estaBloqueadoNuevo;

                    if (estaBloqueadoNuevo) {
                        equipo.bloqueo.fechaBloqueo = new Date();
                        equipo.bloqueo.bloqueadoPor = req.usuario?.nombre || 'Sistema';

                        cambiosParaNota.push(`🔒 BLOQUEADO (${equipo.bloqueo.tipo || 'sin tipo'}): ${estaBloqueadoAnterior} → true | Por: ${equipo.bloqueo.bloqueadoPor}`);
                    } else {
                        const fechaAnterior = equipo.bloqueo.fechaBloqueo;
                        const porAnterior = equipo.bloqueo.bloqueadoPor;

                        equipo.bloqueo.fechaBloqueo = null;
                        equipo.bloqueo.bloqueadoPor = null;

                        cambiosParaNota.push(`🔓 DESBLOQUEADO: ${estaBloqueadoAnterior} → false${porAnterior ? ` | Bloqueado por: ${porAnterior}` : ''}${fechaAnterior ? ` | Desde: ${new Date(fechaAnterior).toLocaleDateString('es-AR')}` : ''}`);
                    }
                }
            }

            // --- tipo ---
            if (bloqueo.tipo !== undefined) {
                const tipoAnterior = equipo.bloqueo.tipo;
                const tipoNuevo = bloqueo.tipo || null;

                if (tipoAnterior !== tipoNuevo) {
                    cambiosParaNota.push(`bloqueo.tipo: "${tipoAnterior || 'ninguno'}" → "${tipoNuevo || 'ninguno'}"`);
                    equipo.bloqueo.tipo = tipoNuevo;
                }
            }

            camposActualizados.bloqueo = equipo.bloqueo;
            equipo.markModified('bloqueo');
        }

        // ==========================================
        // NOTA DE AUDITORÍA (una sola)
        // ==========================================
        if (cambiosParaNota.length > 0) {
            if (!equipo.notas) equipo.notas = [];
            equipo.notas.push({
                texto: `[EDICIÓN] ${cambiosParaNota.join(' | ')}`,
                fecha: new Date(),
                usuario: {
                    nombre: req.usuario?.nombre || 'Sistema'
                },
                tipo: 'importante'
            });
            camposActualizados.notaAuditoria = true;
        }

        // ==========================================
        // AGREGAR NOTA MANUAL (si viene)
        // ==========================================
        if (agregarNota) {
            if (!agregarNota.texto) {
                return res.status(400).json({
                    ok: false,
                    message: 'El texto de la nota es obligatorio'
                });
            }

            equipo.notas.push({
                texto: agregarNota.texto,
                fecha: agregarNota.fecha || new Date(),
                usuario: {
                    nombre: agregarNota.usuario?.nombre || req.usuario?.nombre || 'Sistema'
                },
                tipo: agregarNota.tipo || 'general'
            });
            camposActualizados.notaAgregada = agregarNota.texto;
        }

        // ==========================================
        // REEMPLAZAR NOTAS COMPLETAS (si viene)
        // ==========================================
        if (notas && Array.isArray(notas)) {
            equipo.notas = notas.map(nota => ({
                texto: nota.texto,
                fecha: nota.fecha || new Date(),
                usuario: {
                    nombre: nota.usuario?.nombre || req.usuario?.nombre || 'Sistema'
                },
                tipo: nota.tipo || 'general'
            }));
            camposActualizados.notasReemplazadas = true;
        }

        // ==========================================
        // GUARDAR
        // ==========================================
        await equipo.save();

        return res.status(200).json({
            ok: true,
            message: 'Equipo actualizado exitosamente',
            data: equipo,
            cambios: camposActualizados
        });

    } catch (error) {
        console.error('Error al editar equipo:', error);

        if (error.code === 11000) {
            return res.status(409).json({
                ok: false,
                message: 'Ya existe un equipo con ese IMEI en el sistema'
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al editar equipo: ${error.message}`
        });
    }
};

// ==========================================
// 🔍 OBTENER EQUIPO POR ID
// ==========================================
const obtenerEquipoPorId = async (req, res) => {
    try {
        const { id } = req.params;

        const equipo = await Equipos.findById(id)
            .populate('ventaAsociada', 'cliente fechaRealizada tipoVenta')
            .populate('ventaOrigen', 'cliente fechaRealizada tipoVenta');

        if (!equipo) {
            return res.status(404).json({
                ok: false,
                message: 'Equipo no encontrado'
            });
        }

        return res.status(200).json({
            ok: true,
            data: equipo
        });

    } catch (error) {
        console.error('Error al obtener equipo:', error);
        return res.status(500).json({
            ok: false,
            message: `Error al obtener equipo: ${error.message}`
        });
    }
};

// ==========================================
// 📋 LISTAR EQUIPOS (con filtros y paginación)
// ==========================================
// ==========================================
// 📋 LISTAR EQUIPOS (con filtros y paginación)
// ==========================================
const listarEquipos = async (req, res) => {
    try {
        const {
            origen,
            disponible,
            estado,
            nombre,
            modelo,
            capacidad,
            imei,
            localidad,
            desde,
            hasta,
            busqueda,   // 👈 NUEVO: búsqueda global inteligente
            pagina = 1,
            limite = 50
        } = req.query;

        // ==========================================
        // CONSTRUIR FILTROS
        // ==========================================
        const filtros = {};
        const condicionesAnd = [];  // 👈 Acumulador para búsqueda inteligente

        if (origen && origen !== '') {
            filtros.origen = origen;
        }

        if (disponible !== undefined && disponible !== '') {
            filtros.disponible = disponible === 'true';
        }

        if (estado) {
            filtros.estado = estado;
        }

        // ==========================================
        // 👉 BÚSQUEDA INTELIGENTE (nombre, modelo, capacidad, imei)
        // ==========================================
        // Acepta: "IPHONE 17", "17 PRO", "IPHONE 13 PRO MAX", etc.
        // Cada palabra busca en nombre, modelo, capacidad e imei
        const terminoBusqueda = (busqueda && busqueda.trim() !== '')
            ? busqueda.trim()
            : (nombre && nombre.trim() !== '')
                ? nombre.trim()
                : null;

        if (terminoBusqueda) {
            const palabras = terminoBusqueda
                .split(/\s+/)
                .filter(p => p.length > 0);

            if (palabras.length > 0) {
                const condicionesPalabras = palabras.map(palabra => {
                    const rx = new RegExp(
                        palabra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                        'i'
                    );
                    return {
                        $or: [
                            { nombre: rx },
                            { modelo: rx },
                            { capacidad: rx },
                            { imei: rx }
                        ]
                    };
                });
                condicionesAnd.push(...condicionesPalabras);
            }
        }

        // Filtros individuales explícitos (por si el front los envía)
        if (modelo && modelo.trim() !== '') {
            const rxModelo = new RegExp(
                modelo.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                'i'
            );
            condicionesAnd.push({ modelo: rxModelo });
        }

        if (capacidad && capacidad.trim() !== '') {
            const rxCapacidad = new RegExp(
                capacidad.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                'i'
            );
            condicionesAnd.push({ capacidad: rxCapacidad });
        }

        if (imei && imei.trim() !== '') {
            const rxImei = new RegExp(
                imei.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                'i'
            );
            condicionesAnd.push({ imei: rxImei });
        }

        if (localidad) {
            filtros.localidad = localidad.toLowerCase().trim();
        }

        if (desde && hasta) {
            filtros.fechaIngreso = {
                $gte: new Date(desde),
                $lte: new Date(hasta)
            };
        }

        // ==========================================
        // COMBINAR CONDICIONES CON $and
        // ==========================================
        if (condicionesAnd.length > 0) {
            filtros.$and = condicionesAnd;
        }

        // ==========================================
        // PAGINACIÓN
        // ==========================================
        const skip = (parseInt(pagina) - 1) * parseInt(limite);
        const limit = parseInt(limite);

        // ==========================================
        // CONSULTAR EQUIPOS (incluyendo notas)
        // ==========================================
        const [equipos, total] = await Promise.all([
            Equipos.find(filtros)
                .sort({ fechaIngreso: -1 })
                .skip(skip)
                .limit(limit)
                .populate({
                    path: 'ventaAsociada',
                    select: 'cliente.nombre cliente.apellido cliente.dni localidad tipoVenta fechaRealizada montoTotal montoPagado conducta_pago producto.nombre producto.modelo producto.capacidad'
                })
                .populate({
                    path: 'ventaOrigen',
                    select: 'cliente.nombre cliente.apellido cliente.dni localidad tipoVenta fechaRealizada montoTotal montoPagado conducta_pago producto.nombre producto.modelo producto.capacidad'
                })
                .lean(),
            Equipos.countDocuments(filtros)
        ]);

        // 👉 Formatear notas de cada equipo (fecha legible)
        const equiposConNotasFormateadas = equipos.map(equipo => ({
            ...equipo,
            notas: (equipo.notas || []).map(nota => ({
                texto: nota.texto,
                tipo: nota.tipo || 'general',
                fecha: nota.fecha,
                fechaFormateada: nota.fecha
                    ? new Date(nota.fecha).toLocaleDateString('es-AR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    })
                    : null,
                usuario: {
                    nombre: nota.usuario?.nombre || 'Sistema'
                }
            }))
        }));

        // ==========================================
        // CALCULAR TOTALES GENERALES (sin importar disponibilidad)
        // ==========================================
        const totalesGenerales = await Equipos.aggregate([
            { $match: filtros },
            {
                $group: {
                    _id: null,
                    totalStockCantidad: {
                        $sum: { $cond: [{ $eq: ['$origen', 'stock'] }, 1, 0] }
                    },
                    totalCanjeCantidad: {
                        $sum: { $cond: [{ $eq: ['$origen', 'canje'] }, 1, 0] }
                    },
                    totalCostoStock: {
                        $sum: { $cond: [{ $eq: ['$origen', 'stock'] }, '$precioCompra', 0] }
                    },
                    totalVentaStock: {
                        $sum: { $cond: [{ $eq: ['$origen', 'stock'] }, '$precioVenta', 0] }
                    },
                    totalTasadoCanje: {
                        $sum: { $cond: [{ $eq: ['$origen', 'canje'] }, '$valorTasado', 0] }
                    }
                }
            }
        ]);

        const totales = totalesGenerales[0] || {
            totalStockCantidad: 0,
            totalCanjeCantidad: 0,
            totalCostoStock: 0,
            totalVentaStock: 0,
            totalTasadoCanje: 0
        };

        totales.totalVentaGeneral = totales.totalVentaStock + totales.totalTasadoCanje;

        // ==========================================
        // RESUMEN DE DISPONIBLES
        // ==========================================
        const resumenDisponibles = await Equipos.aggregate([
            { $match: { ...filtros, disponible: true } },
            {
                $group: {
                    _id: '$origen',
                    cantidad: { $sum: 1 },
                    totalCompra: { $sum: '$precioCompra' },
                    totalVenta: { $sum: '$precioVenta' },
                    totalTasado: { $sum: '$valorTasado' }
                }
            }
        ]);

        const disponiblesStock = resumenDisponibles.find(r => r._id === 'stock') || { cantidad: 0, totalCompra: 0, totalVenta: 0 };
        const disponiblesCanje = resumenDisponibles.find(r => r._id === 'canje') || { cantidad: 0, totalTasado: 0 };

        // ==========================================
        // PAGINACIÓN
        // ==========================================
        const totalPaginas = Math.ceil(total / limit);
        const hayMas = parseInt(pagina) < totalPaginas;
        const restantes = Math.max(0, total - (parseInt(pagina) * limit));

        return res.status(200).json({
            ok: true,
            data: {
                equipos: equiposConNotasFormateadas,
                paginacion: {
                    total,
                    pagina: parseInt(pagina),
                    limite: limit,
                    totalPaginas,
                    hayMas,
                    restantes
                },
                totales: {
                    totalStockCantidad: totales.totalStockCantidad || 0,
                    totalCanjeCantidad: totales.totalCanjeCantidad || 0,
                    totalCostoStock: totales.totalCostoStock || 0,
                    totalVentaStock: totales.totalVentaStock || 0,
                    totalTasadoCanje: totales.totalTasadoCanje || 0,
                    totalVentaGeneral: totales.totalVentaGeneral || 0,
                    stockDisponibleCantidad: disponiblesStock.cantidad || 0,
                    canjeDisponibleCantidad: disponiblesCanje.cantidad || 0,
                    gananciaPotencialStock: (disponiblesStock.totalVenta || 0) - (disponiblesStock.totalCompra || 0)
                },
                resumen: {
                    stock: {
                        cantidadDisponible: disponiblesStock.cantidad || 0,
                        valorTotalCompra: disponiblesStock.totalCompra || 0,
                        valorTotalVenta: disponiblesStock.totalVenta || 0,
                        gananciaPotencial: (disponiblesStock.totalVenta || 0) - (disponiblesStock.totalCompra || 0)
                    },
                    canje: {
                        cantidadDisponible: disponiblesCanje.cantidad || 0,
                        valorTotalTasado: disponiblesCanje.totalTasado || 0
                    }
                }
            }
        });

    } catch (error) {
        console.error('Error al listar equipos:', error);
        return res.status(500).json({
            ok: false,
            message: `Error al listar equipos: ${error.message}`
        });
    }
};
// ==========================================
// 🗑️ ELIMINAR EQUIPO
// ==========================================
const eliminarEquipo = async (req, res) => {
    try {
        const { id } = req.params;

        const equipo = await Equipos.findById(id);

        if (!equipo) {
            return res.status(404).json({
                ok: false,
                message: 'Equipo no encontrado'
            });
        }

        if (equipo.ventaAsociada && equipo.fechaVenta) {
            return res.status(400).json({
                ok: false,
                message: 'No se puede eliminar un equipo que ya ha sido vendido'
            });
        }

        await equipo.deleteOne();

        return res.status(200).json({
            ok: true,
            message: 'Equipo eliminado exitosamente'
        });

    } catch (error) {
        console.error('Error al eliminar equipo:', error);
        return res.status(500).json({
            ok: false,
            message: `Error al eliminar equipo: ${error.message}`
        });
    }
};

// ==========================================
// 🔍 OBTENER EQUIPO CANJE POR VENTA ORIGEN
// ==========================================
const obtenerEquipoCanjePorVenta = async (req, res) => {
    try {
        const { id } = req.params;  // ID de la venta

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
        // BUSCAR EQUIPO CANJE POR ventaOrigen
        // ==========================================
        const equipoCanje = await Equipos.findOne({
            ventaOrigen: id,
            origen: 'canje'
        })
        .select('nombre modelo capacidad imei color bateria estado valorTasado origen fechaRecepcion localidad')
        .lean();

        if (!equipoCanje) {
            return res.status(404).json({
                ok: false,
                message: 'No se encontró equipo canje asociado a esta venta'
            });
        }

        return res.status(200).json({
            ok: true,
            data: {
                equipoCanje
            }
        });

    } catch (error) {
        console.error('Error al obtener equipo canje por venta:', error);

        // Error de ID inválido
        if (error.name === 'CastError') {
            return res.status(400).json({
                ok: false,
                message: 'ID de venta inválido'
            });
        }

        return res.status(500).json({
            ok: false,
            message: `Error al obtener equipo canje: ${error.message}`
        });
    }
};

// ==========================================
// EXPORTAR
// ==========================================
module.exports = {
    cargarEquipo,
    cargarEquipoCanje,
    editarEquipo,
    obtenerEquipoPorId,
    listarEquipos,
    eliminarEquipo,

    obtenerEquipoCanjePorVenta
    //marcarComoVendido,
    //reingresarEquipo
};