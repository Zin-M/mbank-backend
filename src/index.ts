import express, { Request, Response } from "express";

const app = express();
const port = process.env.PORT || 3000;

// Middleware to parse JSON bodies
app.use(express.json());

// Typed route handler
app.get("/", (req: Request, res: Response) => {
  res.json({ message: "Hello, TypeScript with Express!" });
});

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});
