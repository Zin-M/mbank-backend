import type { Application } from "express";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";

/**
 * Swagger / OpenAPI configuration.
 */
const swaggerOptions: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "MBank API",
      version: "1.0.0",
      description: "API documentation for the MBank backend",
    },
  },
  // Scan route files for JSDoc swagger annotations
  apis: ["./src/modules/**/*.routes.ts"],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

/**
 * Register Swagger UI at `/api-docs`.
 */
export function setupSwagger(app: Application): void {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  console.log("📄 Swagger docs available at /api-docs");
}
