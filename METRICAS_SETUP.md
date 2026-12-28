# Panel de métricas de Cesarín

## Activación
1. En Firebase Console (proyecto cesarin-experiencias), Authentication > Sign-in method, habilitar Anonymous (Anónimo). No deshabilitar Google.
2. Publicar conjuntamente `firestore:rules,hosting` con Firebase CLI.
3. Abrir https://cesarin-experiencias.web.app/metricas.html e ingresar con el Gmail de Alejandro. También hay acceso en Mi Club.

## Datos
- Eventos de experiencia: una vez por identidad anónima de navegador, tipo de evento y fecha de Perú. El SDK usa una app Firebase nombrada distinta a la sesión Google para no interferir con el Club. No añade nombres, teléfonos, correos ni códigos a los eventos.
- Clic hacia Maps no prueba que se publicó una reseña. Un giro es observado solo al recibir la respuesta exitosa del servicio, sin importar si la animación termina. No se importan giros anteriores ni se verifican canjes de ruleta.
- Los datos del Club se consultan directamente de clubMembers, clubVisits y clubClaims con las fechas de creación; la consulta no accede a los perfiles. Las compras y altas de un mismo período son flujos, no necesariamente la misma cohorte.
- Acceso al panel: cuenta Google verificada exacta establecida en reglas. Los demás usuarios, incluso personal de caja, no pueden listar estas colecciones.
- La telemetría no es un sistema antifraude: un atacante capaz de crear múltiples cuentas anónimas puede inflar cifras. Revisar cuotas y considerar Firebase App Check y política de retención antes de escalar. No usa funciones de pago, pero consume cuota de Auth y Firestore. No se almacena historial de datos locales de la ruleta.
- La medición empieza después de desplegar y habilitar Anonymous; puede perder eventos si el navegador bloquea el SDK o la conexión. Los datos históricos de Club ya existentes sí se consultan.
- Las reglas se validaron con Firebase Emulator, incluyendo permisos, eventos inválidos, duplicados, y regresión del Club.


## Recorrido guiado (HU03–HU06)
- El embudo incluye identidades anónimas por día que registraron `journey_start`; calcula intersecciones acumuladas por etapa. No demuestra el orden cronológico exacto ni la atribución causal. No hay verificación de publicación de reseñas en Maps. Las ramas de clic, regreso, continuar y omitir pueden superponerse.
- Los eventos nuevos se conservan temporalmente en una cola local para reintentar al cargar otra pantalla o recuperar conexión el mismo día. No contienen datos personales ni códigos de premios. El registro de Club se mide después de completar un alta nueva.
- El resultado de la ruleta ofrece continuar al Club. Desde allí, el acceso al premio vuelve a la ruleta, que recupera el resultado desde su fuente existente. El indicador local no contiene códigos ni autoriza canjes.
