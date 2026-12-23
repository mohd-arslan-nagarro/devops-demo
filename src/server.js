const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`devops-demo listening on port ${PORT} (env=${process.env.APP_ENV || 'local'})`);
});
