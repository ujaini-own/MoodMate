# Use an official Node.js runtime as a parent image
FROM node:18-alpine

# Set the working directory to the root of the app structure in the container
WORKDIR /usr/src/app

# Copy package.json and package-lock.json first to leverage Docker cache
# We prefer copying just the server dependency files first
COPY server/package*.json ./server/

# Install dependencies defined in server/package.json
WORKDIR /usr/src/app/server
RUN npm install

# Return to root to copy the rest of the application
WORKDIR /usr/src/app

# Copy the rest of the application code
COPY . .

# Expose the port the app runs on
EXPOSE 5000

# Define environment variable for PORT (optional, defaults to 5000 in code)
ENV PORT=5000

# Command to run the application
# We run from the root, so we point to server/index.js
CMD ["node", "server/index.js"]
