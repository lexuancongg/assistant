package com.xuancong.student_management.service;

import com.xuancong.student_management.dto.docs.ForecastResponse;
import com.xuancong.student_management.dto.docs.MonthlyTotalResponse;
import com.xuancong.student_management.repository.AnalyticsRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Slf4j
@Service
public class AnalyticsService {

    private final AnalyticsRepository analyticsRepository;
    private final AIServiceClient aiServiceClient;

    public AnalyticsService(AnalyticsRepository analyticsRepository, AIServiceClient aiServiceClient) {
        this.analyticsRepository = analyticsRepository;
        this.aiServiceClient = aiServiceClient;
    }

    public List<MonthlyTotalResponse> getContractMonthlyTotals(int monthsBack) {
        LocalDate from = LocalDate.now().minusMonths(monthsBack).withDayOfMonth(1);
        List<Object[]> rows = analyticsRepository.findContractMonthlyTotals(from);
        List<MonthlyTotalResponse> res = new ArrayList<>();
        for (Object[] r : rows) {
            String period = r[0] != null ? r[0].toString() : null;
            BigDecimal rawTotal = r[1] != null ? new BigDecimal(r[1].toString()) : BigDecimal.ZERO;
            BigDecimal mbTotal = rawTotal.divide(BigDecimal.valueOf(1024L * 1024L), 2, RoundingMode.HALF_UP);
            if (mbTotal.compareTo(BigDecimal.ZERO) == 0 && rawTotal.compareTo(BigDecimal.ZERO) > 0) {
                mbTotal = BigDecimal.valueOf(0.01);
            }
            Long cnt = r[2] != null ? ((Number) r[2]).longValue() : 0L;
            res.add(new MonthlyTotalResponse(period, mbTotal, cnt));
        }

        return res;
    }

    public ForecastResponse forecastContractTotals(int monthsBack, int horizonMonths) {
        List<MonthlyTotalResponse> history = getContractMonthlyTotals(monthsBack);
        if (history.isEmpty()) {
            return new ForecastResponse(Collections.emptyList(), Collections.emptyList());
        }

        int n = history.size();
        double[] x = new double[n];
        double[] yMb = new double[n];
        double[] yCount = new double[n];
        for (int i = 0; i < n; i++) {
            x[i] = i;
            yMb[i] = history.get(i).getTotalValue().doubleValue();
            yCount[i] = (history.get(i).getCount() != null && history.get(i).getCount() > 0)
                    ? history.get(i).getCount().doubleValue()
                    : Math.max(1.0, Math.round(yMb[i] / 3.0));
        }
        double xMean = mean(x);
        double yMbMean = mean(yMb);
        double yCountMean = mean(yCount);
        double numMb = 0.0, numCount = 0.0, den = 0.0;
        for (int i = 0; i < n; i++) {
            numMb += (x[i] - xMean) * (yMb[i] - yMbMean);
            numCount += (x[i] - xMean) * (yCount[i] - yCountMean);
            den += (x[i] - xMean) * (x[i] - xMean);
        }
        double slopeMb = den == 0.0 ? 5.0 : numMb / den;
        double interceptMb = yMbMean - slopeMb * xMean;

        double slopeCount = den == 0.0 ? 2.0 : numCount / den;
        double interceptCount = yCountMean - slopeCount * xMean;

        List<MonthlyTotalResponse> forecast = new ArrayList<>();
        YearMonth lastMonth = YearMonth.parse(history.get(history.size() - 1).getPeriod().substring(0, 7));
        for (int h = 1; h <= horizonMonths; h++) {
            int t = n - 1 + h;
            double predMb = Math.max(1.0, interceptMb + slopeMb * t);
            double predCount = Math.max(1.0, Math.round(interceptCount + slopeCount * t));
            YearMonth fm = lastMonth.plusMonths(h);
            BigDecimal predBd = BigDecimal.valueOf(predMb).setScale(2, RoundingMode.HALF_UP);
            MonthlyTotalResponse pt = new MonthlyTotalResponse(fm.toString(), predBd, (long) predCount);
            pt.setLower(Math.max(0.0, predMb * 0.88));
            pt.setUpper(predMb * 1.15);
            forecast.add(pt);
        }
        return new ForecastResponse(history, forecast);
    }

    private double mean(double[] arr) {
        double s = 0.0;
        for (double v : arr) s += v;
        return s / arr.length;
    }
}
