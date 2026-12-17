FROM nginx:1.27-alpine
WORKDIR /etc/nginx
COPY . ./
EXPOSE 8080
ENTRYPOINT ["/bin/sh", "/etc/nginx/entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
