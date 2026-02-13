# Chatbot + Ollama (Docker Compose)

Este compose levanta:
- Ollama (LLM) en `http://localhost:11434`
- Chatbot API en `http://localhost:3005`

## Requisitos
- Docker Desktop (Windows)
- RAM recomendada: 8 GB o mas (el modelo Mistral 7B puede requerir ~4-5 GB solo para cargar)

## Preparar el modelo
Si ya tienes el GGUF, colocalo en `ollama_models/` junto al `Modelfile.mistral`.
La carpeta `ollama_models/` queda montada en Ollama para que el modelo persista.

Si vas a correrlo en otra maquina:
1. Copia toda la carpeta `chatbot-api/`.
2. Asegurate de incluir `ollama_models/` con el `.gguf` y `Modelfile.mistral`.
3. Verifica que Docker Desktop tenga al menos 8 GB asignados (Settings -> Resources).

## Levantar todo
Desde esta carpeta:

```powershell
docker-compose up --build
```

## Verificar
- Ollama: `http://localhost:11434`
- Chatbot API: `http://localhost:3005/health`

## Notas importantes
- El servicio `ollama-init` crea automaticamente el modelo `mistral-local` si no existe.
- El chatbot espera a que Ollama este saludable y a que `ollama-init` termine.
- Si existe otro contenedor usando el mismo puerto del host, hay conflicto. Si el otro esta apagado, no hay conflicto.
- Los contenedores no se crean dentro de una carpeta del proyecto. Docker los guarda internamente. La unica carpeta persistente que usamos es `ollama_models/` para los modelos.
- Si el modelo tarda en cargar, el timeout de Ollama se ajusto a 10 minutos para evitar cortes por carga lenta.

## Comandos utiles
```powershell
# Ver contenedores
docker-compose ps

# Ver logs
docker-compose logs -f

# Detener todo
docker-compose down
```
