import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
} from "../ui/chart";

// Mock Data
const leaveData = [
  { name: "CL", available: 12, used: 4 },
  { name: "SL", available: 10, used: 2 },
  { name: "EL", available: 15, used: 5 },
  { name: "Comp-Off", available: 3, used: 1 },
];

const salaryData = [
  { month: "Jan", gross: 50000, net: 45000 },
  { month: "Feb", gross: 50000, net: 45000 },
  { month: "Mar", gross: 55000, net: 49500 },
  { month: "Apr", gross: 55000, net: 49500 },
  { month: "May", gross: 55000, net: 49500 },
  { month: "Jun", gross: 60000, net: 54000 },
];

const policyData = [
  { name: "Acknowledged", value: 15 },
  { name: "Pending", value: 3 },
];

const attendanceData = [
  { day: "Mon", hours: 8.5 },
  { day: "Tue", hours: 9.0 },
  { day: "Wed", hours: 8.0 },
  { day: "Thu", hours: 9.5 },
  { day: "Fri", hours: 8.2 },
];

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042"];

export default function MyDashboardHrms() {
  return (
    <PageContainer title="My HR Dashboard">
      {/* Top Section: Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-body font-medium text-muted-foreground">Attendance Score</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-display font-bold">98%</div>
            <p className="text-caption text-muted-foreground mt-1">This month</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-body font-medium text-muted-foreground">Leave Balance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-display font-bold">40 Days</div>
            <p className="text-caption text-muted-foreground mt-1">Across all types</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-body font-medium text-muted-foreground">Open Issues</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-display font-bold">1</div>
            <p className="text-caption text-muted-foreground mt-1">Pending resolution</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-body font-medium text-muted-foreground">Policy Compliance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-display font-bold">83%</div>
            <p className="text-caption text-muted-foreground mt-1">3 pending acknowledgments</p>
          </CardContent>
        </Card>
      </div>

      {/* Middle Section: Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Leave Balance */}
        <Card>
          <CardHeader>
            <CardTitle>Leave Balance by Type</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ChartContainer config={{ available: { label: "Available", color: "var(--chart-2)" }, used: { label: "Used", color: "var(--chart-4)" } }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={leaveData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar dataKey="available" fill="var(--color-available)" name="Available" maxBarSize={40} />
                    <Bar dataKey="used" fill="var(--color-used)" name="Used" maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          </CardContent>
        </Card>

        {/* Chart 2: Salary Trend */}
        <Card>
          <CardHeader>
            <CardTitle>Salary Trend (Last 6 Months)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ChartContainer config={{ gross: { label: "Gross", color: "var(--chart-3)" }, net: { label: "Net", color: "var(--chart-5)" } }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={salaryData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Line type="monotone" dataKey="gross" stroke="var(--color-gross)" name="Gross" />
                    <Line type="monotone" dataKey="net" stroke="var(--color-net)" name="Net" />
                  </LineChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          </CardContent>
        </Card>

        {/* Chart 3: Policy Compliance */}
        <Card>
          <CardHeader>
            <CardTitle>Policy Compliance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ChartContainer config={{
                acknowledged: { label: "Acknowledged", color: "var(--chart-3)" },
                pending: { label: "Pending", color: "var(--chart-4)" }
              }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Pie
                      data={policyData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {policyData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={index === 0 ? "var(--color-acknowledged)" : "var(--color-pending)"} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          </CardContent>
        </Card>

        {/* Chart 4: Monthly Attendance */}
        <Card>
          <CardHeader>
            <CardTitle>Weekly Attendance (Hours)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ChartContainer config={{ hours: { label: "Hours", color: "var(--chart-2)" } }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={attendanceData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="day" />
                    <YAxis />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar dataKey="hours" fill="var(--color-hours)" name="Hours Worked" maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
