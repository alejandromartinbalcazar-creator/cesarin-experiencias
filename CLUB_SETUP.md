# Club Cesarín — piloto v1

## Requisitos
- Proyecto Firebase `cesarin-experiencias`, base Firestore Standard en modo nativo.
- Proveedor Google habilitado en Authentication y dominio de Hosting autorizado.
- No utiliza Cloud Functions ni SMS. La ruleta conserva su sistema de premios anterior.

## Seguridad y operación
1. Desplegar primero las reglas de Firestore: `npx -y firebase-tools@latest deploy --only firestore:rules --project cesarin-experiencias`.
2. En Firebase Console > Firestore, crear la colección `clubStaff` y un documento cuyo ID sea el correo exacto de la cuenta Google autorizada de caja. Campo booleano `active = true`. Esta asignación se realiza solo por un administrador de Firebase. No incluir correos personales en el repositorio.
3. Desplegar Hosting: `npx -y firebase-tools@latest deploy --only hosting --project cesarin-experiencias`.

## Prueba de piloto
- Cuenta A (cliente): entrar a Club, iniciar sesión Google, completar nombre y celular, compartir enlace.
- Cuenta B (cliente nuevo): abrir enlace antes de registrarse, crear cuenta, mostrar QR de visita.
- Cuenta C (personal autorizado): escanear QR con cámara, ingresar a Google, confirmar compra pagada e ingresar ID único de pedido/comprobante.
- Verificar que A obtenga exactamente un amigo y desbloquee el tamal, que B no pueda volver a usar su QR, y que el mismo ID de pedido no sirva dos veces.
- A presenta el QR de canje del tamal; C lo confirma una sola vez.
- Un segundo amigo con compra válida suma otro; solo al alcanzar cinco compras se habilita el combo.
- Verificar que una cuenta no autorizada no puede validar ni canjear, ni consultar datos personales ajenos.
- El miembro invitante no puede ver ni modificar los datos de sus amigos.
- El personal no puede validar su propia compra, sus propios invitados o recompensas. Para pruebas, usar dos cuentas de cliente distintas de la cuenta de caja.

## Consideraciones
- El número de celular es declarado, no verificado por SMS. La identidad técnica es la cuenta Google.
- El sistema confirma una compra mediante validación manual del personal y un ID de pedido único. No comprueba automáticamente el pago en el POS.
- Los premios de 1 y 5 amigos son hitos acumulativos, de un solo uso. No generan giros.
- Las promociones requieren consentimiento separado. Antes de una apertura general, revisar el aviso de tratamiento de datos y las reglas, así como el procedimiento de eliminación de datos.
- Las reglas son un prototipo con validaciones de acceso, esquema y transacciones. Validar contra el emulador y probar de extremo a extremo antes de anunciar el Club.

## Pruebas de reglas
`npx -y firebase-tools@latest emulators:exec --only firestore --project demo-cesarin "node tests/club-rules-test.cjs"`
La prueba usa datos ficticios y el puerto por defecto 8080 (o `FIRESTORE_EMULATOR_HOST`).
