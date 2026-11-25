const express = require('express');
const { check } = require('express-validator');

const { crearCliente, buscarClientePorDni, crearVenta2, eliminarVenta, editarVenta, crearVenta3, agregarCuotasVenta } = require('../controlador/ventas');
const { validarJWTVentas } = require('../midelwaresdefin/ValidarJWT_ventas');
const { validarCampos } = require('../midelwaresdefin/ValidarCampos');
const { validarJWTRolesGerencia } = require('../midelwaresdefin/validarJWTRolesGerencia');

const routerVentas = express.Router();



//crear cliente 2
routerVentas.post('/new-clientes',
  validarJWTRolesGerencia,

    [
      check('dni', 'El DNI es obligatorio y debe tener 8 caracteres').isLength({ min: 8, max: 8 }).isNumeric(),
  
      validarCampos, // Middleware para validar los campos de entrada
    ], crearCliente
);

//bhuscar cliente por dni
routerVentas.get('/buscar-cliente/:dni', validarJWTRolesGerencia, buscarClientePorDni);

routerVentas.delete('/del/:id', validarJWTRolesGerencia, eliminarVenta);

routerVentas.put('/edit/:id', validarJWTRolesGerencia, editarVenta);


//para actualizar toda la venta
//routerVentas.put('/update-vta/:id', actualizarVenta);
  //procesar venta 2
routerVentas.post('/ventas-procesar',
     validarJWTRolesGerencia,
      crearVenta3);

routerVentas.post('/agg/:id/agregar-cuotas', validarJWTRolesGerencia, agregarCuotasVenta);    

module.exports = routerVentas;