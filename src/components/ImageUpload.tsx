import React, { useState, useRef } from "react";
import { Upload, X, Loader2 } from "lucide-react";
import { supabase } from "@/src/lib/supabase";
import { Button } from "./ui/button";
import { toast } from "sonner";
import {portfolioRequest} from "../lib/websitePortfolioApi";

interface ImageUploadProps {
  onUpload: (url: string) => void;
  value?: string;
  label?: string;
  description?: string;
  bucket?: string;
  websiteId?: string;
}

export function ImageUpload({
  onUpload,
  value,
  label = "Image",
  description = "Upload a JPG, PNG or WebP image. Max 5MB.",
  bucket = "website-assets",
  websiteId,
}: ImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;

      // Validation
      if (file.size > 5 * 1024 * 1024) {
        toast.error("File size must be less than 5MB");
        return;
      }

      const allowedTypes = bucket === "website-assets"
        ? ["image/jpeg", "image/png", "image/webp"]
        : ["image/jpeg", "image/png", "image/webp", "image/svg+xml"];
      if (!allowedTypes.includes(file.type)) {
        toast.error(bucket === "website-assets"
          ? "Only JPG, PNG and WebP images are allowed."
          : "Only supported image files are allowed.");
        return;
      }

      setUploading(true);

      if(websiteId){
        const result=await portfolioRequest<{bucket:string;path:string;token:string;publicUrl:string}>("/api/account/websites/"+encodeURIComponent(websiteId)+"/asset-upload",{method:"POST",body:JSON.stringify({mimeType:file.type,size:file.size})});
        const {error}=await supabase.storage.from(result.bucket).uploadToSignedUrl(result.path,result.token,file,{contentType:file.type});
        if(error)throw error;
        onUpload(result.publicUrl);toast.success("Image uploaded successfully");return;
      }
      if (bucket === "website-assets") {
        // Public website assets are writable only through a server-issued, one-use upload token.
        const result = await portfolioRequest<{ bucket: string; path: string; token: string; publicUrl: string }>(
          "/api/admin/assets/upload",
          { method: "POST", body: JSON.stringify({ mimeType: file.type, size: file.size }) },
        );
        const { error } = await supabase.storage.from(result.bucket).uploadToSignedUrl(
          result.path, result.token, file, { contentType: file.type, upsert: false },
        );
        if (error) throw error;
        onUpload(result.publicUrl);
        toast.success("Image uploaded successfully");
      } else {
        const fileExt = file.name.split(".").pop();
        const fileName = `${Math.random().toString(36).substring(2)}_${Date.now()}.${fileExt}`;
        const filePath = `uploads/${fileName}`;
        const { error: uploadError } = await supabase.storage.from(bucket).upload(filePath, file);
        if (uploadError) throw uploadError;
        const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(filePath);
        onUpload(publicUrl);
        toast.success("Image uploaded successfully");
      }
    } catch (error: any) {
      console.error("Upload error:", error);
      toast.error(
        `Upload failed: ${error.message || "Check if storage is configured"}`,
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeImage = () => {
    onUpload("");
  };

  return (
    <div className="space-y-4">
      {label && (
        <label className="block text-sm font-semibold text-slate-900 dark:text-white">
          {label}
        </label>
      )}
      <div className="flex flex-col gap-4">
        {value ? (
          <div className="relative group w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
            <img
              src={value}
              alt="Uploaded thumbnail"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={removeImage}
                className="rounded-xl"
              >
                <X className="h-4 w-4 mr-1" /> Remove
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl"
              >
                <Upload className="h-4 w-4 mr-1" /> Replace
              </Button>
            </div>
          </div>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="w-full aspect-video rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-all hover:border-indigo-400 group"
          >
            <div className="h-12 w-12 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center text-indigo-600 transition-transform group-hover:scale-110">
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <Upload className="h-6 w-6" />
              )}
            </div>
            <div className="text-center">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {uploading ? "Uploading..." : "Click to upload"}
              </p>
              <p className="text-xs text-slate-500 mt-1">{description}</p>
            </div>
          </div>
        )}

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleUpload}
          accept="image/*"
          className="hidden"
        />
      </div>
    </div>
  );
}
