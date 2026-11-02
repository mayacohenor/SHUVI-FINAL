pipeline {
    agent any

    environment {
        IMAGE_NAME = 'shuvi-app'
        CONTAINER_NAME = 'shuvi-app'
        APP_PORT = '3000'
        BASE_URL = 'http://host.docker.internal:3000'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                sh 'npm ci'
            }
        }

        stage('Build Docker Image') {
            steps {
                sh "docker build -t ${IMAGE_NAME}:${BUILD_NUMBER} -t ${IMAGE_NAME}:latest ."
            }
        }

        stage('Run App for E2E Tests') {
            steps {
                sh """
                    docker rm -f ${CONTAINER_NAME}-test || true
                    if [ ! -f .env ]; then cp .env.example .env; fi
                    docker run -d --name ${CONTAINER_NAME}-test \
                        -p ${APP_PORT}:${APP_PORT} \
                        --env-file .env \
                        ${IMAGE_NAME}:${BUILD_NUMBER}
                    sleep 5
                """
            }
        }

        stage('E2E Tests') {
            steps {
                sh """
                    python3 -m venv venv
                    . venv/bin/activate
                    pip install pytest pytest-playwright --quiet
                    playwright install chromium
                    pytest tests/test_shuvi.py -v --tb=short
                """
            }
        }

        stage('Deploy') {
            when {
                branch 'main'
            }
            steps {
                sh """
                    docker rm -f ${CONTAINER_NAME} || true
                    if [ ! -f .env ]; then cp .env.example .env; fi
                    docker run -d --name ${CONTAINER_NAME} \
                        -p ${APP_PORT}:${APP_PORT} \
                        --env-file .env \
                        --restart unless-stopped \
                        ${IMAGE_NAME}:${BUILD_NUMBER}
                """
            }
        }
    }

    post {
        always {
            sh "docker rm -f ${CONTAINER_NAME}-test || true"
        }
        success {
            echo 'Pipeline completed successfully'
        }
        failure {
            echo 'Pipeline failed — check logs above'
        }
    }
}
