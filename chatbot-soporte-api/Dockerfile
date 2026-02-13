FROM node:20-alpine

WORKDIR /app

# Copiar archivos de dependencias
COPY package*.json ./

# Instalar dependencias
RUN npm ci --only=production

# Copiar código fuente y archivos de datos
COPY app.js ./
COPY data ./data
COPY src ./src

# Exponer el puerto
EXPOSE 3005

# Usuario no root para seguridad
USER node

# Comando de inicio
CMD ["npm", "start"]
