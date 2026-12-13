# ---------- Stage 1: build ----------
# Full Node image with all dev tools, used only to compile TypeScript
FROM node:22-alpine AS build
WORKDIR /app

# Copy only the package files first, so Docker caches `npm ci`
# and only reinstalls when dependencies change
COPY package.json package-lock.json ./
RUN npm ci

# Now copy the source and compile TS to dist/
COPY . .
RUN npm run build

# ---------- Stage 2: runtime ----------
# Fresh, small image: no source code or compiler cache from stage 1
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

# Take only what's needed to run, migrate and seed
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/migrations ./migrations
COPY --from=build /app/src ./src

# Don't run as root: the built-in `node` user limits damage if the app is hacked
USER node
EXPOSE 4000

# On start: apply DB migrations, then start the API
CMD ["sh", "-c", "npm run migrate up && node dist/server.js"]