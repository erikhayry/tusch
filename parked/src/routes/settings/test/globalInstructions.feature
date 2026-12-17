Feature: Global instructions on Settings

  @REQ-051
  Scenario Outline: Global instructions are added to every AI generation
    Given I made a comic from the article "https://example.com/article"
    And I saved the global instructions "<instructions>"
    When I <generation>
    Then <result>

    Examples:
      | instructions          | generation                         | result                                                                                 |
      | mock-error:rate-limit | make another comic from an article | the AI says "AI provider rate limit reached, try again shortly" and nothing is added |
      | mock-error:rate-limit | remove its cover and add a new one | the AI says "AI provider rate limit reached, try again shortly" and nothing is added |
      | mock-error:rate-limit | add an image to its panel 1        | the AI says "AI provider rate limit reached, try again shortly" and nothing is added |
      | mock-error:rate-limit | add a panel before its panel 1     | the AI says "AI provider rate limit reached, try again shortly" and nothing is added |
      | Keep it short         | make another comic from an article | the comic is made as usual                                                             |
      |                       | make another comic from an article | the comic is made as usual                                                             |
