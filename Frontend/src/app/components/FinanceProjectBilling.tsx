import React, { useState } from "react";
import { Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import {
  BarChart, Bar,
  LineChart, Line,
  AreaChart, Area,
  XAxis, YAxis, CartesianGrid, ResponsiveContainer
} from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, ChartConfig } from "./ui/chart";
import PageContainer from "./shell/PageContainer";

const mockProjects = [
  { id: "PRJ-001", name: "Metro Extension", openOrder: 500000, actualBilling: 350000, remainingBill: 150000 },
  { id: "PRJ-002", name: "City Mall", openOrder: 1200000, actualBilling: 800000, remainingBill: 400000 },
  { id: "PRJ-003", name: "Highway 9", openOrder: 850000, actualBilling: 250000, remainingBill: 600000 },
  { id: "PRJ-004", name: "Tech Park", openOrder: 2000000, actualBilling: 1800000, remainingBill: 200000 },
  { id: "PRJ-005", name: "Residential Complex", openOrder: 600000, actualBilling: 600000, remainingBill: 0 },
];

const chartConfig: ChartConfig = {
  actualBilling: { label: "Actual Billing", color: "hsl(var(--chart-1))" },
  remainingBill: { label: "Remaining to Bill", color: "hsl(var(--chart-2))" }
};

export default function FinanceProjectBilling() {
  const [searchTerm, setSearchTerm] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [chartType, setChartType] = useState("bar");

  // Filter projects based on search
  const filteredProjects = mockProjects.filter((p) =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Compute metrics
  const totalOpenOrder = filteredProjects.reduce((acc, p) => acc + p.openOrder, 0);
  const totalActualBilling = filteredProjects.reduce((acc, p) => acc + p.actualBilling, 0);
  const totalRemaining = filteredProjects.reduce((acc, p) => acc + p.remainingBill, 0);

  const renderChart = () => {
    switch (chartType) {
      case "line":
        return (
          <LineChart data={filteredProjects}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" />
            <YAxis />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line type="monotone" dataKey="actualBilling" stroke="var(--color-actualBilling)" strokeWidth={2} />
            <Line type="monotone" dataKey="remainingBill" stroke="var(--color-remainingBill)" strokeWidth={2} />
          </LineChart>
        );
      case "area":
        return (
          <AreaChart data={filteredProjects}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" />
            <YAxis />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Area type="monotone" dataKey="actualBilling" fill="var(--color-actualBilling)" stroke="var(--color-actualBilling)" fillOpacity={0.4} />
            <Area type="monotone" dataKey="remainingBill" fill="var(--color-remainingBill)" stroke="var(--color-remainingBill)" fillOpacity={0.4} />
          </AreaChart>
        );
      case "bar":
      default:
        return (
          <BarChart data={filteredProjects}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" />
            <YAxis />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="actualBilling" fill="var(--color-actualBilling)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="remainingBill" fill="var(--color-remainingBill)" radius={[4, 4, 0, 0]} />
          </BarChart>
        );
    }
  };

  return (
    <PageContainer title="Finance Project Billing">
      <div className="p-6 space-y-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight">Finance - Project Billing</h1>
          <p className="text-muted-foreground">Overview of project billing status and pending invoices.</p>
        </div>

        <Card>
          <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-end">
            <div className="flex-1 space-y-2 w-full">
              <Label>Search Project</Label>
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name or code..."
                  className="pl-8"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2 w-full md:w-auto">
              <Label>From Date</Label>
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="space-y-2 w-full md:w-auto">
              <Label>To Date</Label>
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Open Order Status (as of today)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${totalOpenOrder.toLocaleString()}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Actual Billing</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${totalActualBilling.toLocaleString()}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Amount Remaining to Bill</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${totalRemaining.toLocaleString()}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Billing Analytics</CardTitle>
            <div className="w-48">
              <Select value={chartType} onValueChange={setChartType}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Chart Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bar">Bar Chart</SelectItem>
                  <SelectItem value="line">Line Chart</SelectItem>
                  <SelectItem value="area">Area Chart</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="w-full">
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height={300}>
                  {renderChart()}
                </ResponsiveContainer>
              </div>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
