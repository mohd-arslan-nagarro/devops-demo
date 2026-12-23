FROM jenkins/jenkins:lts-jdk21
USER root

# Docker CLI from Docker's official repo (Debian's docker.io client is too old for Docker Engine 29)
# + Node.js 20 for npm ci / lint / test / SonarQube JS analysis
RUN apt-get update && apt-get install -y ca-certificates curl gnupg \
 && install -m 0755 -d /etc/apt/keyrings \
 && curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
      > /etc/apt/sources.list.d/docker.list \
 && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
 && apt-get install -y docker-ce-cli nodejs \
 && rm -rf /var/lib/apt/lists/* \
 && git config --system http.lowSpeedLimit 1000 \
 && git config --system http.lowSpeedTime 20   # abort stalled git transfers instead of hanging
