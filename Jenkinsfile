pipeline {
  agent any

  // Local Jenkins can't receive GitHub webhooks, so poll the repo every ~2 minutes
  triggers { pollSCM('H/2 * * * *') }

  options {
    buildDiscarder(logRotator(numToKeepStr: '15'))
    disableConcurrentBuilds()
  }

  environment {
    APP     = 'devops-demo'
    VERSION = "1.0.${BUILD_NUMBER}"
    NEXUS   = 'http://localhost:8081'   // Jenkins runs on the host network
  }

  stages {
    stage('Install') {
      steps { retry(3) { sh 'npm ci' } }
    }

    stage('Lint') {
      steps { sh 'npm run lint' }
    }

    stage('Unit Test') {
      steps { sh 'npm test' }
      post  { always { junit 'reports/junit.xml' } }
    }

    stage('Security: Dependency Audit') {
      steps { sh 'npm audit --audit-level=high' }
    }

    stage('SonarQube Analysis') {
      steps {
        retry(3) {
          script {
            def scanner = tool 'SonarScanner'
            withSonarQubeEnv('sonar') {
              sh "${scanner}/bin/sonar-scanner -Dsonar.projectVersion=${VERSION}"
            }
          }
        }
      }
    }

    stage('Quality Gate') {
      steps {
        timeout(time: 5, unit: 'MINUTES') {
          waitForQualityGate abortPipeline: true
        }
      }
    }

    stage('Package Artifact') {
      steps {
        sh 'tar -czf $APP-$VERSION.tgz src package.json package-lock.json'
        archiveArtifacts artifacts: '*.tgz', fingerprint: true
      }
    }

    stage('Publish to Nexus') {
      steps {
        // Single-quoted shell: Groovy never interpolates the secret into the command text
        withCredentials([usernamePassword(credentialsId: 'nexus-creds',
                                          usernameVariable: 'NU', passwordVariable: 'NP')]) {
          sh 'curl -f -u "$NU:$NP" --upload-file $APP-$VERSION.tgz $NEXUS/repository/app-artifacts/$APP/$VERSION/$APP-$VERSION.tgz'
        }
      }
    }

    stage('Deploy DEV') {
      steps {
        sh '''
          for i in 1 2 3; do docker build --network host --build-arg APP_VERSION=$VERSION -t $APP:$VERSION . && break; sleep 5; done
          docker image inspect $APP:$VERSION > /dev/null
          docker rm -f $APP-dev || true
          docker run -d --name $APP-dev --restart unless-stopped -p 3001:3000 -e APP_ENV=dev $APP:$VERSION
          curl -f --retry 10 --retry-delay 2 --retry-connrefused http://localhost:3001/health
        '''
      }
    }

    stage('Approve PROD') {
      steps {
        timeout(time: 1, unit: 'HOURS') {
          input message: "Deploy ${env.VERSION} to PROD?", ok: 'Deploy'
        }
      }
    }

    stage('Deploy PROD') {
      steps {
        sh '''
          docker rm -f $APP-prod || true
          docker run -d --name $APP-prod --restart unless-stopped -p 3002:3000 -e APP_ENV=prod $APP:$VERSION
          curl -f --retry 10 --retry-delay 2 --retry-connrefused http://localhost:3002/health
        '''
      }
    }
  }

  post {
    success { echo "Pipeline succeeded: ${APP} ${VERSION} deployed." }
    failure { echo "Pipeline FAILED for ${APP} ${VERSION} - later stages were skipped." }
  }
}
