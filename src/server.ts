import "dotenv/config";
import app from "./app.js";
import { connectDataBase } from "./config/database.js";

const PORT = Number(process.env.PORT) || 5000;

const startServer = async () => {
  try{
    await connectDataBase();

    app.listen(PORT, () => {
      console.log(
        `ShopKart API running on http://localhost:${PORT}`
      );
    });
    
  }catch (error) {
    console.error("Error starting the server:", error);
    process.exit(1);
  }
}

startServer();