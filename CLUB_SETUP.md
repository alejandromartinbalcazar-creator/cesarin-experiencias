# Club Cesarín — piloto v2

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
- Cuenta B (cliente nuevo): abrir enlace antes de registrarse, crear cuenta, ver la invitación lista y mostrar QR de visita después de pagar.
- Cuenta C (personal autorizado): escanear QR con cámara, ingresar a Google, abrir el enlace del QR después de comprobar el pago: la visita se valida automáticamente.
- Verificar que A obtenga exactamente un amigo y desbloquee el tamal, que B no pueda volver a usar su QR.
- A presenta el QR de canje del tamal; C lo confirma una sola vez.
- Un segundo amigo con compra válida suma otro; solo al alcanzar cinco compras se habilita el combo.
- Verificar que una cuenta no autorizada no puede validar ni canjear, ni consultar datos personales ajenos.
- El miembro invitante no puede ver ni modificar los datos de sus amigos.
- Al escanear, si el personal ya inició sesión, no hay pasos adicionales. El canje de premios conserva la confirmación explícita. El personal no puede validar su propia compra, sus propios invitados o recompensas. Para pruebas, usar dos cuentas de cliente distintas de la cuenta de caja.

## Consideraciones
- El número de celular es declarado, no verificado por SMS. La identidad técnica es la cuenta Google.
- El sistema registra una compra mediante el escaneo autorizado del personal después de comprobar el pago; no pide ID de pedido. El mismo invitado solo cuenta una vez. No comprueba automáticamente el pago en el POS. El QR es de uso único efectivo por invitado; no abrir el enlace antes de comprobar su compra.
- Los premios de 1 y 5 amigos son hitos acumulativos, de un solo uso. No generan giros.
- Las promociones requieren consentimiento separado. Antes de una apertura general, revisar el aviso de tratamiento de datos y las reglas, así como el procedimiento de eliminación de datos.
- Las reglas son un prototipo con validaciones de acceso, esquema y transacciones. Validar contra el emulador y probar de extremo a extremo antes de anunciar el Club.

## Pruebas de reglas
`npx -y firebase-tools@latest emulators:exec --only firestore --project demo-cesarin "node tests/club-rules-test.cjs"`
La prueba usa datos ficticios y el puerto por defecto 8080 (o `FIRESTORE_EMULATOR_HOST`).

## Café de bienvenida
- El invitado registrado puede canjear el café al realizar su primer pedido, antes del pago; el personal confirma su entrega. La visita se valida después del pago por separado. Las visitas validadas previamente no reciben automáticamente este premio.
- El invitado muestra el QR del café; el personal autorizado confirma su entrega después de darlo. El registro de canje es único y no puede modificarse desde el cliente.
- Pruebas: comprobar disponibilidad antes de la visita, canjear una vez, validar visita después del pago, denegar intentos por cuentas sin invitación, por personal no autorizado, por el propio invitado y canjes duplicados.
- Los premios anteriores del invitante siguen siendo los mismos; la nueva escala de premios aún no está implementada.
