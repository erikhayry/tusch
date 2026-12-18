Feature: Progress while a request runs

  @REQ-032
  Scenario Outline: Submissions can't be doubled
    Given <setup>
    When I <action>, pressing it twice in a row
    Then it ran once

    Examples:
      | setup                 | action                       |
      | I saved my OpenAI key | save the models on Settings  |
      | I saved my OpenAI key | make a comic from an article |

  @REQ-041
  Scenario Outline: A running submission shows what is running
    Given I saved my OpenAI key
    When I <action> and it is still running after 1 seconds
    Then <shows>

    Examples:
      | action                       | shows                                     |
      | save the models on Settings  | the "Models" group says "Saving settings" |
      | make a comic from an article | the activity card says "Creating comic"   |

  @REQ-042
  Scenario: A running AI request shows the time elapsed
    Given I saved my OpenAI key
    When I make a comic from an article and it is still running after 12 seconds
    Then the activity card shows "0:12"
    When it finishes
    Then the card and its time are gone

  @REQ-043
  Scenario Outline: Screen readers hear the start and the end, not the ticks
    Given I saved my OpenAI key
    When I <action> and it is still running after 5 seconds
    Then "<start>" is announced once, and the ticking time is in no live region
    When it finishes
    Then <end>

    Examples:
      | action                                   | start                                              | end                                                      |
      | save the models on Settings              | Saving settings                                    | "Models saved." is announced                             |
      | save the models on Settings and it fails | Saving settings                                    | the error is shown, and "Models saved." is not announced |
      | make a comic from an article             | Creating comic. This can take a couple of minutes. | the new comic opens in the workspace                     |
