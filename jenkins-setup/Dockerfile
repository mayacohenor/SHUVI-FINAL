FROM jenkins/jenkins:lts

USER root

# Install Docker CLI, Node.js, npm, Python & pip so Jenkins can run pipeline stages
RUN apt-get update && \
    apt-get install -y docker.io python3 python3-pip python3-venv nodejs npm && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# Allow jenkins user to use docker socket
RUN usermod -aG docker jenkins

USER jenkins
