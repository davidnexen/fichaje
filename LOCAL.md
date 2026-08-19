# Probar fichaje en tu ordenador

Para verlo funcionando en tu máquina antes de subirlo a ningún sitio. Todo se
queda en tu ordenador: no toca la base de datos de Railway ni la de nadie.

Hay dos caminos. **El primero es un solo comando** y es el recomendado.

---

## Camino 1 · Con Docker (recomendado)

No necesitas instalar Node ni PostgreSQL: Docker se ocupa de todo.

### 1. Instala Docker Desktop

Descárgalo de **[docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/)**,
instálalo como cualquier otro programa y ábrelo. Espera a que el icono de la
ballena deje de moverse: eso significa que está listo.

### 2. Descarga el código

En **[github.com/davidnexen/fichaje](https://github.com/davidnexen/fichaje)**,
botón verde **Code** → **Download ZIP**. Descomprímelo donde quieras, por
ejemplo en el Escritorio.

### 3. Abre una terminal en esa carpeta

- **Mac:** clic derecho sobre la carpeta descomprimida → *Servicios* → **Nueva
  terminal en la carpeta**.
- **Windows:** abre la carpeta, haz clic en la barra de dirección, escribe `cmd`
  y pulsa Enter.

### 4. Un solo comando

```
docker compose up
```

La primera vez tarda unos minutos (descarga y prepara todo). Cuando termine
verás estas líneas:

```
[seed] Listo.
[fichaje] servidor escuchando en el puerto 3000 (development)
```

### 5. Abre la aplicación

**[http://localhost:3000](http://localhost:3000)**

Entra con cualquiera de estos usuarios de prueba:

| Usuario | Contraseña | Qué ve |
|---|---|---|
| `admin` | `AdminPrueba2026` | Todo: empresa, personas, equipos, auditoría |
| `ana.garcia` | `ManagerPrueba2026` | Su equipo (Producto y Operaciones) |
| `luis.martin` | `EmpleadoPrueba2026` | Solo lo suyo |

Vienen con **tres semanas de fichajes ya cargados**, para que los paneles y los
informes tengan contenido de verdad. Incluye a propósito un olvido de fichaje
con su incidencia pendiente, para que puedas probar el flujo de aprobación.

### Para parar y volver a empezar

| Qué quieres | Comando |
|---|---|
| Parar | `Ctrl` + `C` |
| Volver a arrancar (conserva lo que hayas hecho) | `docker compose up` |
| Empezar de cero, borrando todo | `docker compose down -v` |

### Probarlo desde el móvil, en tu misma red

Averigua la dirección IP de tu ordenador (en Mac: *Ajustes → Wi-Fi → Detalles*;
en Windows: `ipconfig`), y desde el móvil abre `http://ESA-IP:3000`.

Verás la aplicación, pero **no podrás instalarla en la pantalla de inicio**: para
eso hace falta HTTPS, y eso solo lo tendrás en Railway. Para probar la
instalación como app, hay que desplegar.

---

## Camino 2 · Sin Docker

Si prefieres no instalar Docker. Son más pasos, pero ninguno complicado.

### 1. Instala Node.js y PostgreSQL

- **Node.js 20 o superior**: [nodejs.org](https://nodejs.org) (versión LTS).
- **PostgreSQL 14 o superior**:
  - Mac: [Postgres.app](https://postgresapp.com) es lo más sencillo.
  - Windows: el [instalador oficial](https://www.postgresql.org/download/windows/).
    Apunta la contraseña que te pida para el usuario `postgres`.

### 2. Crea la base de datos

Abre **pgAdmin** (viene con PostgreSQL) o la terminal de Postgres.app, y crea una
base de datos vacía llamada `fichaje`.

### 3. Prepara el proyecto

En una terminal, dentro de la carpeta del proyecto:

```
npm install
```

Copia el fichero `.env.example` a `.env` y edítalo con un editor de texto. Solo
hay que tocar dos líneas:

```
DATABASE_URL="postgresql://postgres:TU_CONTRASENA@127.0.0.1:5432/fichaje?schema=public"
JWT_SECRET="cualquier-cosa-larga-de-mas-de-32-caracteres-para-pruebas-locales"
```

### 4. Arranca

```
npm run build
npm run start:local
```

Y abre **[http://localhost:3000](http://localhost:3000)** con los mismos usuarios
de prueba de la tabla de arriba.

---

## Diferencias con Railway

Lo que pruebas en tu ordenador es la misma aplicación, con dos matices:

| | En tu ordenador | En Railway |
|---|---|---|
| Datos | Seis usuarios y tres semanas de fichajes de prueba | Vacío: tu empresa y tu usuario real |
| Dirección | `http://localhost:3000` | `https://…up.railway.app` |
| Instalable como app en el móvil | No (necesita HTTPS) | Sí |
| Quién puede entrar | Solo tú | Tu equipo, desde cualquier sitio |

Los datos de prueba **solo existen en tu ordenador**. El despliegue de Railway
arranca vacío: nunca se mezclan.
