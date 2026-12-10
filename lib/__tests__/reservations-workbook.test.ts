import { Readable } from "node:stream"
import ExcelJS from "exceljs"
import { expect, it } from "vitest"
import { renderStackedBarChartPng } from "@/lib/reservations-chart.server"
import { deriveReportPeriods } from "@/lib/reservations-export"
import { buildGrantStyleReportModel } from "@/lib/reservations-report-model"
import { buildGrantStyleWorkbook } from "@/lib/reservations-workbook.server"
import { makeReservation } from "./helpers"

it("exports a reservations workbook with readable rows and embedded PNG charts", async () => {
  const currentRows = [makeReservation({ listing_name: "Fixture lodge" })]
  const model = buildGrantStyleReportModel({
    currentReservations: currentRows,
    previousReservations: [],
    lastYearReservations: [],
    periods: deriveReportPeriods("2026-07-01", "2026-07-28", "2026-07-31"),
  })
  const chart = await renderStackedBarChartPng({
    title: "Reservations",
    categories: ["Fixture lodge"],
    series: [{ name: "Current", color: "#13342D", values: [1] }],
    valueKind: "count",
    currencySymbol: "",
  })
  expect(chart.png.subarray(1, 4).toString("ascii")).toBe("PNG")
  const bytes = await buildGrantStyleWorkbook({
    clientName: "Fixture client",
    dateField: "check_in",
    model,
    currentRows,
    previousRows: [],
    lastYearRows: [],
    charts: { reservations: chart, revenue: chart },
  })
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.read(Readable.from([bytes]))
  expect(workbook.getWorksheet("Summary")?.getImages()).toHaveLength(2)
  expect(workbook.getWorksheet("Reservations")?.getRow(2).values).toContain("Fixture lodge")
  expect(workbook.getWorksheet("Comparison")).toBeDefined()
})
