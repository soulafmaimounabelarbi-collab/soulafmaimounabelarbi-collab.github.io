'use strict';
// Rebuild index.html from data/content.json without starting the server:  npm run build
const path = require('path');
const store = require('./lib/store').create(path.resolve(__dirname, '..'));
store.buildSite();
console.log('index.html rebuilt from data/content.json');
