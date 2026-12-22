FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 5173
# The Vite server also provides the 3D model upload API, so a static build alone is not enough.
CMD ["npm", "run", "dev", "--", "--port", "5173", "--strictPort"]
