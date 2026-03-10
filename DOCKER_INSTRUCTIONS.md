# Docker Instructions for MoodMate

## Prerequisites
- Ensure [Docker Desktop](https://www.docker.com/products/docker-desktop/) is installed and running.
- Ensure you have a [Docker Hub](https://hub.docker.com/) account if you plan to push the image.

## 1. Build the Docker Image

Open your terminal in the root directory (where the `Dockerfile` is located) and run:

```bash
docker build -t moodmate .
```

This creates a local Docker image named `moodmate`.

## 2. Run the Container locally

To run the application, you need to map the port and provide necessary environment variables.

```bash
docker run -p 5000:5000 -e MONGODB_URI="your_mongodb_connection_string" moodmate
```

> **Note:** If you are running MongoDB locally on your host machine, `localhost` inside the container will not point to your host. You may need to use `host.docker.internal` instead of `localhost` in your connection string (e.g., `mongodb://host.docker.internal:27017/moodmate`).

### Running with full environment variables
If you have an `.env` file, you can pass it directly (though be careful with paths), or pass flags individually:

```bash
docker run -p 5000:5000 \
  -e MONGODB_URI="mongodb://host.docker.internal:27017/moodmate" \
  -e OPENAI_API_KEY="your_key_here" \
  moodmate
```

## 3. Push to Docker Hub

1.  **Login to Docker Hub** in your terminal:
    ```bash
    docker login
    ```
    (Enter your username and password when prompted)

2.  **Tag the image** with your Docker Hub username:
    ```bash
    docker tag moodmate <your-dockerhub-username>/moodmate:v1
    ```
    *Replace `<your-dockerhub-username>` with your actual Docker Hub username.*

3.  **Push the image**:
    ```bash
    docker push <your-dockerhub-username>/moodmate:v1
    ```

4.  **Verify**: Check your Docker Hub repository to see the pushed image.
