# Poner fichaje en marcha en Railway

Guía paso a paso. Está escrita para hacerse entera desde el navegador: **no hay
que instalar nada ni escribir ningún comando**.

Tiempo aproximado: 20 minutos.

---

## Antes de empezar

Necesitas tres cosas:

1. **Una cuenta de GitHub con acceso al repositorio** `davidnexen/fichaje`.
2. **Una tarjeta de crédito** para Railway (ver [¿Qué cuesta?](#qué-cuesta) más abajo:
   son unos 5 € al mes).
3. **Un sitio donde guardar una contraseña larga** — el gestor de contraseñas del
   navegador vale perfectamente.

> **Nota sobre tu usuario de GitHub.** Me dijiste que tu usuario es
> `daviddrubioo`, pero el repositorio pertenece a `davidnexen`. Cuando Railway te
> pida acceso al repositorio, asegúrate de estar conectado con la cuenta que
> tiene acceso a `davidnexen/fichaje`. Si no aparece en la lista, es que estás
> con la cuenta equivocada.

---

## Parte 1 · Crear la cuenta y el proyecto

### Paso 1. Crear la cuenta en Railway

1. Entra en **[railway.com](https://railway.com)**.
2. Pulsa **Login** y elige **Login with GitHub**.
3. Autoriza a Railway.

Railway te pedirá verificar la cuenta con una tarjeta antes de poder desplegar
nada permanente. Es normal.

### Paso 2. Crear el proyecto desde el repositorio

1. Pulsa **New Project**.
2. Elige **Deploy from GitHub repo**.
3. Si es la primera vez, Railway te pedirá instalar su aplicación en GitHub.
   Cuando pregunte a qué repositorios dar acceso, elige **`davidnexen/fichaje`**
   (o «All repositories», da igual).
4. Selecciona **`davidnexen/fichaje`** en la lista.

### Paso 2b. Si Railway crea DOS servicios, quédate con uno

Esto pasa casi siempre, así que no te asustes. Railway inspecciona el
repositorio, ve que tiene dos partes (`server` y `web`) y propone **un servicio
para cada una**, con nombres como `@fichaje/server` y `@fichaje/web`.

**No es lo que queremos.** Este proyecto es **un solo servicio**: el mismo
programa sirve la API y la aplicación. Con dos servicios, ninguno funcionaría.

Antes de desplegar nada:

1. **Elimina `@fichaje/web`.** Pulsa sobre su tarjeta, entra en **Settings**,
   baja del todo y usa **Remove** / **Delete Service**. Todavía no se ha
   desplegado nada, así que no se pierde nada.
2. **Arregla `@fichaje/server`.** Pulsa sobre su tarjeta, entra en **Settings** y
   cambia:
   - **Root Directory** (a veces bajo *Source*): pondrá `server` o `/server`.
     **Déjalo vacío, o ponlo a `/`.**
   - **Service Name**: ponle `fichaje`, para que se entienda de un vistazo.
   - Si hay un **Build Command** o un **Start Command** ya rellenos, **bórralos**.

Ese cambio de *Root Directory* es lo importante: el fichero que le dice a Railway
cómo construir y arrancar el proyecto (`railway.json`) está en la raíz del
repositorio, y Railway solo lo encuentra si el servicio apunta ahí. Una vez
apuntando a la raíz, los comandos se configuran solos:

| | |
|---|---|
| Build | `npm run build` |
| Start | `npm run start:production` |

> Si prefieres empezar de cero: borra los dos servicios y vuelve a añadir el
> repositorio con **+ Add → GitHub Repo**; cuando te ofrezca elegir entre las
> partes del proyecto, busca la opción de usar **el repositorio completo**.

Mientras tanto, el servicio **fallará** al construirse. Es lo esperado: todavía
no hay base de datos ni variables. Ignóralo y sigue.

### Paso 3. Añadir la base de datos

1. Dentro del proyecto, pulsa **+ New** (o **Create**).
2. Elige **Database** → **Add PostgreSQL**.

Aparecerá un segundo recuadro llamado **Postgres** junto al de la aplicación. Ya
está: no hay que configurar nada más en él.

### Paso 4. Configurar las variables

Este es el paso importante. Pulsa sobre el recuadro de **la aplicación** (no el
de Postgres) y ve a la pestaña **Variables**.

Añade estas cuatro, una por una (**New Variable**, nombre a la izquierda, valor a
la derecha):

| Nombre | Valor |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `JWT_SECRET` | *(ver abajo)* |
| `NODE_ENV` | `production` |
| `TRUST_PROXY` | `1` |

**Sobre `DATABASE_URL`:** ojo, **no es una dirección: es una referencia**. Se
escribe literalmente `${{Postgres.DATABASE_URL}}`, con las llaves dobles
incluidas, y Railway la sustituye sola por la dirección real de tu base de datos.

La forma más segura de ponerla es con el botón **`{}`** que aparece en el campo
de valor: púlsalo, elige el servicio **Postgres** y luego su variable
**DATABASE_URL**. Así no hay que escribir nada a mano.

> **No copies aquí la dirección que aparece en `.env.example`.** Esa es la de un
> entorno local y apunta a `127.0.0.1`, que dentro del contenedor de Railway
> significa «esta misma máquina», donde no hay ninguna base de datos. El
> servidor no arrancaría y el despliegue fallaría en el healthcheck.

Si al recuadro de la base de datos le pusiste un nombre distinto de `Postgres`,
usa ese nombre en la referencia.

**Sobre `JWT_SECRET`:** es la clave con la que se firman las sesiones. Tiene que
ser larga y aleatoria, y **no debe conocerla nadie más** — por eso no te la doy
yo generada. La forma más fácil de conseguir una:

> Abre el gestor de contraseñas de tu navegador (o 1Password, Bitwarden, el
> llavero de Apple…), pide **generar una contraseña de 64 caracteres**, y pega
> ese valor aquí. Guárdala también en el gestor por si algún día hace falta.

Si algún día cambias este valor, todo el mundo tendrá que volver a iniciar
sesión. No pasa nada más grave que eso.

**Lo que NO debes configurar:** `PORT`. Railway lo asigna solo y ponerlo a mano
rompe el despliegue.

### Paso 5. Crear tu empresa y tu usuario

Añade ahora estas seis variables más. Sirven para crear tu empresa y tu usuario
administrador en el primer arranque, y **las borrarás en el paso 8**.

| Nombre | Valor de ejemplo | Qué es |
|---|---|---|
| `BOOTSTRAP_COMPANY_NAME` | `Estudio Rubio` | El nombre de tu empresa, tal como quieres verlo en la aplicación |
| `BOOTSTRAP_COMPANY_SLUG` | `estudio-rubio` | Identificador interno: minúsculas, sin espacios ni acentos |
| `BOOTSTRAP_ADMIN_USERNAME` | `david` | Con lo que iniciarás sesión |
| `BOOTSTRAP_ADMIN_PASSWORD` | *(inventa una de al menos 10 caracteres)* | Tu contraseña inicial. La cambiarás en el primer acceso |
| `BOOTSTRAP_ADMIN_FIRSTNAME` | `David` | Tu nombre |
| `BOOTSTRAP_ADMIN_LASTNAME` | `Rubio` | Tus apellidos |

### Paso 6. Crear la dirección web

1. En el recuadro de la aplicación, ve a **Settings** → **Networking**.
2. Pulsa **Generate Domain**.

Railway te dará una dirección del tipo
`fichaje-production-a1b2.up.railway.app`. **Esa es la dirección de tu aplicación.**
Guárdala: es la que compartirás con tu equipo.

Al guardar las variables, Railway vuelve a desplegar solo. Espera a que el
recuadro de la aplicación se ponga en verde (**Success**). Tarda dos o tres
minutos la primera vez.

Si quieres ver qué está pasando, entra en la pestaña **Deployments** y abre el
despliegue en curso. Cuando todo va bien, al final del registro verás algo así:

```
All migrations have been successfully applied.
[bootstrap] Empresa "Estudio Rubio" y administrador "david" creados.
[fichaje] servidor escuchando en el puerto 8080 (production)
```

---

## Parte 2 · Primer acceso

### Paso 7. Entra y cambia tu contraseña

1. Abre en el navegador la dirección del paso 6.
2. Entra con el usuario y la contraseña que pusiste en el paso 5.
3. La aplicación te obligará a elegir una contraseña nueva antes de dejarte
   hacer nada más. Es intencionado: la del paso 5 estaba escrita en un panel de
   configuración y no debe seguir siendo válida.

### Paso 8. Borra la contraseña inicial de Railway

Vuelve a **Variables** y **borra estas dos**:

- `BOOTSTRAP_ADMIN_PASSWORD`
- `BOOTSTRAP_COMPANY_SLUG` *(opcional, ya no hace nada)*

Las demás `BOOTSTRAP_*` puedes dejarlas o borrarlas: una vez creado el usuario,
el sistema las ignora.

> **Por qué importa:** mientras esa variable exista, tu contraseña inicial está
> escrita en claro en un panel al que puede acceder cualquiera con tu cuenta de
> Railway.

---

## Parte 3 · Poner en marcha a tu equipo

Ya dentro de la aplicación, ve a **Empresa**:

1. **Pestaña Equipos** → *Nuevo equipo*. Crea los equipos que necesites y marca
   quién los gestiona. (Al principio solo apareces tú: los responsables se
   pueden asignar después, cuando des de alta a los managers.)
2. **Pestaña Personas** → *Dar de alta a una persona*. Por cada compañero:
   - Elige un usuario del tipo `nombre.apellido`.
   - Elige su rol: **Empleado**, **Manager** (ve los equipos que le asignes) o
     **Administrador** (ve toda la empresa).
   - Asígnale un equipo.
   - Al guardar, la aplicación te mostrará **una contraseña temporal**. Cópiala y
     dásela a esa persona **en mano o por un canal privado**. No podrás volver a
     verla; si se pierde, generas otra con el botón *Nueva contraseña*.
3. Cada persona, al entrar por primera vez, tendrá que cambiar esa contraseña.

---

## Parte 4 · Instalarla en el móvil

La aplicación se instala desde el navegador, sin pasar por ninguna tienda.

**En iPhone (Safari, tiene que ser Safari):**
1. Abre la dirección de la aplicación.
2. Pulsa el botón de compartir (el cuadrado con la flecha hacia arriba).
3. Baja y pulsa **Añadir a pantalla de inicio**.

**En Android (Chrome):**
1. Abre la dirección de la aplicación.
2. Menú **⋮** → **Añadir a pantalla de inicio** (o **Instalar aplicación**).

A partir de ahí se abre a pantalla completa, con su icono, como cualquier otra
app. La sesión dura una semana antes de pedir la contraseña otra vez.

---

## ¿Qué cuesta?

Railway cobra por consumo. Para un equipo de menos de diez personas:

- **Plan Hobby: 5 $/mes**, que incluyen 5 $ de consumo. La aplicación y la base
  de datos de un equipo pequeño entran de sobra en ese margen.
- En la práctica, esperas pagar los **5 $ mínimos al mes** (unos 4,50 €).

Puedes ver el gasto en tiempo real en **Usage**, dentro de tu cuenta.

---

## Si algo va mal

**El despliegue aparece en rojo (Failed).**
Entra en **Deployments**, abre el despliegue fallido y mira el final del
registro. Los errores más habituales:

| Lo que dice el registro | Qué significa |
|---|---|
| `JWT_SECRET debe tener al menos 32 caracteres` | La clave del paso 4 es demasiado corta |
| `DATABASE_URL es obligatoria` | Falta esa variable, o el nombre del recuadro de Postgres no es `Postgres` |
| `Can't reach database server at 127.0.0.1` | En `DATABASE_URL` hay una dirección local en lugar de la referencia `${{Postgres.DATABASE_URL}}` |
| `JWT_SECRET sigue siendo el valor de ejemplo` | Copiaste el texto de ejemplo en lugar de generar una clave |
| `Can't reach database server` | La base de datos aún se estaba creando. Vuelve a desplegar (**Redeploy**) |
| `Missing script: "start:production"` | El servicio apunta a `server/` en lugar de a la raíz. Revisa el **Root Directory** (paso 2b) |
| `Cannot find module` o falla al construir la aplicación | Lo mismo: **Root Directory** mal puesto |

**Tengo dos servicios y no sé cuál es cuál.**
Debe haber exactamente dos recuadros: la aplicación (`fichaje`) y la base de
datos (`Postgres`). Si hay un tercero llamado `@fichaje/web` o `@fichaje/server`,
sobra: vuelve al paso 2b.

**La página carga pero no puedo entrar.**
Comprueba en el registro del despliegue que aparece la línea
`[bootstrap] Empresa ... y administrador ... creados.`. Si no está, es que
faltaba `BOOTSTRAP_ADMIN_PASSWORD` cuando se desplegó: añádela y pulsa
**Redeploy**.

**He perdido mi contraseña de administrador.**
Vuelve a poner `BOOTSTRAP_ADMIN_PASSWORD` con un valor nuevo y **cambia también**
`BOOTSTRAP_ADMIN_USERNAME` por uno que no exista (por ejemplo `admin2`). Al
redesplegar se creará un segundo administrador con el que podrás entrar y
arreglar el primero. Borra las variables después.

---

## Copias de seguridad

Los fichajes son un registro que la ley obliga a conservar cuatro años, así que
conviene no depender de un único sitio.

En el recuadro de **Postgres**, pestaña **Backups**, Railway ofrece copias
automáticas. Actívalas. Además, una vez al mes viene bien entrar en la
aplicación y descargar el **Registro de fichajes** desde *Empresa → Resumen →
Exportar*, guardando el CSV en tu Drive: es una copia legible que no depende de
Railway para nada.

---

## Cuando haya cambios en el código

Railway está conectado a GitHub: **cada vez que se suba código a la rama
principal del repositorio, se despliega solo**. No hay que hacer nada.

Si un despliegue sale mal, en **Deployments** puedes volver a la versión anterior
con **Redeploy** sobre el último despliegue que funcionaba.
