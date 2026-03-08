import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Rocket } from "lucide-react";
import { insertApplicationSchema, type InsertApplication } from "@shared/schema";
import { useCreateApplication } from "@/hooks/use-applications";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

export default function CreateApplication() {
  const [, setLocation] = useLocation();
  const createApplication = useCreateApplication();

  const form = useForm<InsertApplication>({
    resolver: zodResolver(insertApplicationSchema),
    defaultValues: {
      name: "",
      description: "",
      repositoryUrl: "",
    },
  });

  const onSubmit = (data: InsertApplication) => {
    createApplication.mutate(data, {
      onSuccess: (newApp) => {
        setLocation(`/applications/${newApp.id}`);
      }
    });
  };

  return (
    <div className="max-w-3xl mx-auto p-6 md:p-8 animate-in slide-in-from-bottom-4 duration-500">
      <Link href="/" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground mb-8 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-2" />
        Back to Dashboard
      </Link>

      <div className="mb-8">
        <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground">Create Application</h1>
        <p className="text-muted-foreground mt-2">Set up a new application container for deployments.</p>
      </div>

      <Card className="p-8 border-white/5 bg-card/50 backdrop-blur-sm rounded-2xl shadow-xl shadow-black/20">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-foreground/80">Application Name</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g. production-api" 
                      className="bg-background/50 border-white/10 focus:border-primary focus:ring-primary/20 h-12 px-4 rounded-xl"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-foreground/80">Description</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="What does this service do?" 
                      className="bg-background/50 border-white/10 focus:border-primary focus:ring-primary/20 resize-none min-h-[100px] p-4 rounded-xl"
                      {...field} 
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="repositoryUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-foreground/80">GitHub Repository URL</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="https://github.com/username/repo" 
                      className="bg-background/50 border-white/10 focus:border-primary focus:ring-primary/20 h-12 px-4 rounded-xl font-mono text-sm"
                      {...field} 
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="pt-4 border-t border-white/5 flex justify-end">
              <Button 
                type="submit" 
                disabled={createApplication.isPending}
                className="bg-gradient-to-r from-primary to-primary/80 text-white shadow-lg shadow-primary/20 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all h-12 px-8 rounded-xl font-semibold"
              >
                {createApplication.isPending ? "Creating..." : "Create Application"}
                {!createApplication.isPending && <Rocket className="w-4 h-4 ml-2" />}
              </Button>
            </div>
          </form>
        </Form>
      </Card>
    </div>
  );
}
