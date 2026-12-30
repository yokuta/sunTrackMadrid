El mapa usa `datos/puntos.json` y `datos/direcciones.json`, proyecciones de los GeoJSON originales. Los ficheros `solar/NN.bin` proceden de `terrace_shadows_2025_WNN.parquet` del bucket público de SunTrack. W06 devuelve 404 y se aproxima con W05. Para regenerarlos, guarda las semanas como `01.parquet` … `52.parquet` y ejecuta desde la raíz `node tools/index-weeks.mjs /ruta/parquet`. Se comprueba cada valor por hora de Madrid antes de guardar. La semana ISO 53 usa la 52. Los polígonos se consultan aparte al seleccionar una terraza. Regenera los 512 bloques con `node tools/parcelas.mjs /ruta/parquet`. Cada bloque (id módulo 512) contiene WKB EPSG:25830 sin pérdida para todas las semanas de sus terrazas. Se deduplican los WKB idénticos dentro del bloque y se comprueba la descompresión byte a byte frente a cada fila. No se requieren credenciales ni consultas a R2 en el navegador. Comprueba los datos con `node tools/parcelas.test.mjs`.

Para regenerar `js/vendor.js`, instala en un directorio de trabajo esbuild@0.28.2, wkx@0.5.0, proj4@2.9.2, buffer@6.0.3 e hyparquet@1.35.3. Desde la raíz con estas dependencias disponibles:

```
npx esbuild tools/vendor-entry.js --bundle --format=esm --alias:util=./tools/inherit.js --outfile=js/vendor.js --minify --target=chrome100 --inject:tools/buffer-shim.js
```

Leaflet 1.9.4 se sirve localmente. Ver licencias.html.