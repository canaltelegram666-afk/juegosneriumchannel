# Fuente maestra de NERIUM V6

El ZIP original `NERIUM-GAMES-FLOR-LOGIN-TAB-FIX-V6.zip` se incorporó a este repositorio desde los archivos fuente del proyecto.

Para conservar la fuente original sin exponerla como contenido público del sitio, el archivo comprimido se guarda en diez fragmentos Base64:

- `nerium-v6-01.b64` a `nerium-v6-10.b64`

El script `scripts/build-pages.mjs` los une, reconstruye el archivo TAR.XZ y extrae la carpeta original `firebase-site`. No se reconstruyen ni sustituyen los juegos. Solo se adaptan los enlaces de regreso al menú para el subdirectorio de GitHub Pages.

No edites los fragmentos ni las copias HTML generadas. Para futuras actualizaciones, sustituye la fuente maestra completa y regenera los fragmentos.
