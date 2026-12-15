Feature: Progress while a submission runs

  @REQ-032
  Scenario Outline: Submissions show progress and can't be doubled
    Given <setup>
    When I <action>, pressing it twice in a row
    Then a progress bar showed while it ran, and it ran once

    Examples:
      | setup                                                                     | action                           |
      | I saved my OpenAI key                                                     | save the models on Settings      |
      | I made a comic whose panel 1 has an image I replaced                      | restore panel 1's previous image |

  @REQ-041
  Scenario Outline: A running submission shows what is running
    Given I saved my OpenAI key
    When I <action> and it is still running after 1 seconds
    Then <shows>

    Examples:
      | action                          | shows                                                                                    |
      | save the models on Settings     | the loader reads "Saving settings..." over a progress bar with no value named by it      |
      | make a comic from an article    | the comic's dialog shows in place of the loader                                          |

  @REQ-042
  Scenario Outline: A running submission shows the seconds elapsed
    Given I saved my OpenAI key
    When I <action> and it is still running after 12 seconds
    Then <shows>
    When it finishes
    Then the loader and its seconds are gone

    Examples:
      | action                                  | shows                   |
      | save the models on Settings             | the loader shows "12 s" |
      | save the models on Settings and it fails | the loader shows "12 s" |
      | make a comic from an article            | no loader shows "12 s"  |

  @REQ-043
  Scenario Outline: Screen readers hear the start and the end, not the ticks
    Given I saved my OpenAI key
    When I <action> and it is still running after 5 seconds
    Then "<start>" is announced once, and the ticking time is in no live region
    When it finishes
    Then <end>

    Examples:
      | action                                   | start                                              | end                                             |
      | save the models on Settings              | Saving settings...                                 | "Done" is announced                             |
      | save the models on Settings and it fails | Saving settings...                                 | the error is shown, and "Done" is not announced |
      | make a comic from an article             | Creating comic. This can take a couple of minutes. | the new comic's page opens                      |
