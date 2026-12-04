# The tools site: static files served by nginx.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY headers.conf /etc/nginx/headers.conf
COPY site/ /usr/share/nginx/html/
