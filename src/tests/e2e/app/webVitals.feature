Feature: Web vitals

  Lighthouse (desktop preset) audits the production build, after the other tests.

  @REQ-039
  Scenario Outline: Core views meet the web vitals budget
    Given the production build runs
    When Lighthouse audits <views>, <runs>, against <budget>
    Then <result>

    Examples:
      | views                                       | runs                      | budget                | result                                      |
      | library, comic, panel and a 100-panel comic | the median of 3 runs each | the budget            | no view misses its budget                   |
      | library                                     | once                      | an LCP budget of 1 ms | the audit fails, naming "library" and "lcp" |
