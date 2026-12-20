import mongoose from "mongoose";

export const connectDataBase = async (): Promise<void> => {
    try{
        const mongoURI = process.env.MONGODB_URI || "";
        if(!mongoURI) {
            throw new Error("MONGODB_URI is not defined in the environment variables");
        }

        await mongoose.connect(mongoURI);

        console.log("Connected to MongoDB successfully");
        console.log(
            "Database:",
            mongoose.connection.name
        );

    } catch (error) {
        console.error("Error connecting to MongoDB:", error);
        throw error;
    }
}