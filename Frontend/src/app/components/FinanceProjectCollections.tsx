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
  { id: "PRJ-001", name: "Metro Extension", actualCollections: 300000, remainingCollect: 50000, pastDue: 2, oneWeekBefore: 1, threeDaysBefore: 0 },
  { id: "PRJ-002", name: "City Mall", actualCollections: 750000, remainingCollect: 50000, pastDue: 0, oneWeekBefore: 3, threeDaysBefore: 1 },
  { id: "PRJ-003", name: "Highway 9", actualCollections: 200000, remainingCollect: 50000, pastDue: 5, oneWeekBefore: 0, threeDaysBefore: 2 },
  { id: "PRJ-004", name: "Tech Park", actualCollections: 1500000, remainingCollect: 300000, pastDue: 0, oneWeekBefore: 0, threeDaysBefore: 0 },
  { id: "PRJ-005", name: "Residential Complex", actualCollections: 600000, remainingCollect: 0, pastDue: 0, oneWeekBefore: 0, threeDaysBefore: 0 },
];

const chartConfig: ChartConfig = {
  actualCollections: { label: "Actual Collections", color: "hsl(var(--chart-1))" },
  remainingCollect: { label: "Remaining to Collect", color: "hsl(var(--chart-2))" }
};

export default function FinanceProjectCollections() {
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
  const totalActualCollections = filteredProjects.reduce((acc, p) => acc + p.actualCollections, 0);
  const totalRemaining = filteredProjects.reduce((acc, p) => acc + p.remainingCollect, 0);
  const totalPastDue = filteredProjects.reduce((acc, p) => acc + p.pastDue, 0);
  const totalOneWeekBefore = filteredProjects.reduce((acc, p) => acc + p.oneWeekBefore, 0);
  const totalThreeDaysBefore = filteredProjects.reduce((acc, p) => acc + p.threeDaysBefore, 0);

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
            <Line type="monotone" dataKey="actualCollections" stroke="var(--color-actualCollections)" strokeWidth={2} />
            <Line type="monotone" dataKey="remainingCollect" stroke="var(--color-remainingCollect)" strokeWidth={2} />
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
            <Area type="monotone" dataKey="actualCollections" fill="var(--color-actualCollections)" stroke="var(--color-actualCollections)" fillOpacity={0.4} />
            <Area type="monotone" dataKey="remainingCollect" fill="var(--color-remainingCollect)" stroke="var(--color-remainingCollect)" fillOpacity={0.4} />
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
            <Bar dataKey="actualCollections" fill="var(--color-actualCollections)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="remainingCollect" fill="var(--color-remainingCollect)" radius={[4, 4, 0, 0]} />
          </BarChart>
        );
    }
  };

  return (
    <PageContainer title="Finance Project Collections">
      <div className="p-6 space-y-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight">Finance - Project Collections</h1>
          <p className="text-muted-foreground">Overview of project collections and reminders.</p>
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

        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">Actual Collections</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold">${totalActualCollections.toLocaleString()}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">Remaining to Collect</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold">${totalRemaining.toLocaleString()}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">Due Date Passed</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-red-500">{totalPastDue}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">1 Week Before</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-orange-500">{totalOneWeekBefore}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">3 Days Before</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-yellow-500">{totalThreeDaysBefore}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Collections Analytics</CardTitle>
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
