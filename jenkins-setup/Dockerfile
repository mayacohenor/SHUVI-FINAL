FROM jenkins/jenkins:lts

USER root

# Install Docker CLI, Node.js, npm, Python3, venv, and browser dependencies for CI/CD
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        docker-cli \
        nodejs \
        npm \
        python3 \
        python3-pip \
        python3-venv \
        curl \
        ca-certificates \
        libnss3 \
        libnspr4 \
        libatk1.0-0t64 \
        libatk-bridge2.0-0t64 \
        libcups2t64 \
        libdrm2 \
        libxkbcommon0 \
        libxcomposite1 \
        libxdamage1 \
        libxfixes3 \
        libxrandr2 \
        libgbm1 \
        libpango-1.0-0 \
        libcairo2 \
        libasound2t64 \
        fonts-liberation \
        xvfb && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# Add jenkins user to docker group
RUN groupadd -f docker && usermod -aG docker jenkins

# Ensure persistent cache folder for Playwright browsers
RUN mkdir -p /var/jenkins_home/.cache && chown -R jenkins:jenkins /var/jenkins_home/.cache

# Allow git operations across UID boundaries in mounted volumes
RUN git config --system --add safe.directory '*'

# Stay as root to avoid docker socket permission errors on Windows Docker Desktop
USER root
